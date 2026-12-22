/**
 * Zstandard frame primitives for the JSONL persistence backend. The backend
 * owns a concatenated-frame container so it can append and recover batches
 * without exposing compression mechanics through the persistence seam.
 * @module dsh-session-persistence-jsonl/zstd
 */

import {
  constants, zstdCompress, zstdDecompress, type ZstdOptions,
} from 'node:zlib'
import { promisify } from 'node:util'
import { NodePrivateZstdFrameDecoder } from './zstd-private-decoder.ts'
import { PublicZstdFrameDecoder } from './zstd-public-decoder.ts'

const ZSTD_MAGIC = 0xFD2FB528
const zstdCompressAsync = promisify(zstdCompress)
const zstdDecompressAsync = promisify(zstdDecompress)
const CHECKSUM_OPTIONS: ZstdOptions = {
  params: { [constants.ZSTD_c_checksumFlag]: 1 },
}
const INCOMPLETE_FRAME_OPTIONS: ZstdOptions = {
  finishFlush: constants.ZSTD_e_flush,
}

/** Byte range occupied by one structurally complete Zstandard frame. */
export interface ZstdFrameRange {
  /** Inclusive frame start. */
  start: number
  /** Exclusive frame end. */
  end: number
}

/** Structural scan result for a concatenated Zstandard stream. */
export interface ZstdFrameScan {
  /** Complete frames in file order. */
  frames: ZstdFrameRange[]
  /** Start of an incomplete final frame, when EOF interrupts one. */
  tornStart?: number
}

/**
 * Locate complete frames without decompressing their blocks. Invalid complete
 * structure rejects; EOF inside the final frame returns its start for repair.
 * @param buffer - complete bytes currently present in the session artifact.
 * @param maxFrames - optional complete-frame limit for metadata-only readers.
 * @returns complete frame ranges and an optional incomplete-final-frame start.
 */
export function scanZstdFrames(buffer: Buffer, maxFrames = Number.POSITIVE_INFINITY): ZstdFrameScan {
  const frames: ZstdFrameRange[] = []
  let offset = 0

  while (offset < buffer.length) {
    const start = offset
    if (buffer.length - offset < 4) return { frames, tornStart: start }
    if (buffer.readUInt32LE(offset) !== ZSTD_MAGIC) {
      throw new Error(`corrupt Zstandard session log: invalid frame magic at byte ${offset}`)
    }
    offset += 4

    if (offset === buffer.length) return { frames, tornStart: start }
    const descriptor = buffer.readUInt8(offset)
    offset += 1
    if ((descriptor & 0x18) !== 0) {
      throw new Error(`corrupt Zstandard session log: reserved frame-header bit at byte ${offset - 1}`)
    }

    const contentSizeFlag = descriptor >>> 6
    const singleSegment = (descriptor & 0x20) !== 0
    const checksum = (descriptor & 0x04) !== 0
    const dictionaryFlag = descriptor & 0x03
    const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag
    const contentSizeBytes = contentSizeFlag === 0
      ? (singleSegment ? 1 : 0)
      : 1 << contentSizeFlag
    const remainingHeaderBytes = (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes
    if (buffer.length - offset < remainingHeaderBytes) return { frames, tornStart: start }
    offset += remainingHeaderBytes

    for (;;) {
      if (buffer.length - offset < 3) return { frames, tornStart: start }
      const blockHeader = buffer.readUIntLE(offset, 3)
      offset += 3
      const lastBlock = (blockHeader & 1) !== 0
      const blockType = (blockHeader >>> 1) & 0x03
      const blockSize = blockHeader >>> 3
      if (blockType === 0x03) {
        throw new Error(`corrupt Zstandard session log: reserved block type at byte ${offset - 3}`)
      }
      const payloadBytes = blockType === 0x01 ? 1 : blockSize
      if (buffer.length - offset < payloadBytes) return { frames, tornStart: start }
      offset += payloadBytes
      if (lastBlock) break
    }

    if (checksum) {
      if (buffer.length - offset < 4) return { frames, tornStart: start }
      offset += 4
    }
    frames.push({ start, end: offset })
    if (frames.length === maxFrames) return { frames }
  }

  return { frames }
}

/**
 * Incremental cursor that determines the byte length of the first Zstandard
 * frame across concatenated chunks without re-concatenating or rescanning
 * earlier blocks. Returns `undefined` while more bytes are needed.
 */
export class ZstdFirstFrameCursor {
  private readonly chunks: Buffer[] = []
  private chunkIndex = 0
  private chunkOffset = 0
  private totalBytes = 0
  private cursorOffset = 0
  private stage: 'magic' | 'descriptor' | 'header' | 'block-header' | 'block-payload' | 'checksum' | 'done' = 'magic'
  private remainingHeaderBytes = 0
  private checksum = false
  private lastBlock = false
  private payloadBytes = 0
  private readonly scratch = Buffer.allocUnsafe(4)

  /**
   * Append the next chunk of bytes read from the start of the stream.
   * @param chunk - next contiguous byte slice from the stream.
   */
  push(chunk: Buffer): void {
    if (chunk.length === 0) return
    this.chunks.push(chunk)
    this.totalBytes += chunk.length
  }

  /**
   * Advance through as much of the first frame as the buffered chunks permit.
   * @returns the exclusive end offset of the first frame once all bytes are buffered, or `undefined` if incomplete.
   * @throws when the frame magic, reserved header bit, or reserved block type is invalid.
   */
  advance(): number | undefined {
    for (;;) {
      switch (this.stage) {
        case 'done':
          return this.cursorOffset
        case 'magic': {
          if (this.totalBytes - this.cursorOffset < 4) return undefined
          this.readBytes(4)
          if (this.scratch.readUInt32LE(0) !== ZSTD_MAGIC) {
            throw new Error('corrupt Zstandard session log: invalid frame magic at byte 0')
          }
          this.stage = 'descriptor'
          break
        }
        case 'descriptor': {
          if (this.totalBytes - this.cursorOffset < 1) return undefined
          const descriptorByteOffset = this.cursorOffset
          this.readBytes(1)
          const descriptor = this.scratch.readUInt8(0)
          if ((descriptor & 0x18) !== 0) {
            throw new Error(`corrupt Zstandard session log: reserved frame-header bit at byte ${descriptorByteOffset}`)
          }
          const contentSizeFlag = descriptor >>> 6
          const singleSegment = (descriptor & 0x20) !== 0
          this.checksum = (descriptor & 0x04) !== 0
          const dictionaryFlag = descriptor & 0x03
          const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag
          const contentSizeBytes = contentSizeFlag === 0
            ? (singleSegment ? 1 : 0)
            : 1 << contentSizeFlag
          this.remainingHeaderBytes = (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes
          this.stage = 'header'
          break
        }
        case 'header': {
          if (this.totalBytes - this.cursorOffset < this.remainingHeaderBytes) return undefined
          this.skipBytes(this.remainingHeaderBytes)
          this.stage = 'block-header'
          break
        }
        case 'block-header': {
          if (this.totalBytes - this.cursorOffset < 3) return undefined
          const blockHeaderOffset = this.cursorOffset
          this.readBytes(3)
          const blockHeader = this.scratch.readUIntLE(0, 3)
          this.lastBlock = (blockHeader & 1) !== 0
          const blockType = (blockHeader >>> 1) & 0x03
          const blockSize = blockHeader >>> 3
          if (blockType === 0x03) {
            throw new Error(`corrupt Zstandard session log: reserved block type at byte ${blockHeaderOffset}`)
          }
          this.payloadBytes = blockType === 0x01 ? 1 : blockSize
          this.stage = 'block-payload'
          break
        }
        case 'block-payload': {
          if (this.totalBytes - this.cursorOffset < this.payloadBytes) return undefined
          this.skipBytes(this.payloadBytes)
          this.stage = this.lastBlock ? (this.checksum ? 'checksum' : 'done') : 'block-header'
          break
        }
        case 'checksum': {
          if (this.totalBytes - this.cursorOffset < 4) return undefined
          this.skipBytes(4)
          this.stage = 'done'
          break
        }
      }
    }
  }

  /**
   * Return the contiguous bytes `[0, length)` of the completed first frame.
   * @param length - exclusive end offset returned by {@link advance}.
   * @returns a buffer view without concatenating when the frame fits in the first chunk.
   */
  slice(length: number): Buffer {
    const first = this.chunks[0]
    if (first !== undefined && first.length >= length) return first.subarray(0, length)
    return Buffer.concat(this.chunks, this.totalBytes).subarray(0, length)
  }

  private readBytes(count: number): void {
    let filled = 0
    while (filled < count) {
      const chunk = this.chunks[this.chunkIndex]
      if (chunk === undefined) throw new Error('corrupt Zstandard session log: unexpected end of frame chunks')
      const take = Math.min(count - filled, chunk.length - this.chunkOffset)
      chunk.copy(this.scratch, filled, this.chunkOffset, this.chunkOffset + take)
      filled += take
      this.chunkOffset += take
      this.cursorOffset += take
      if (this.chunkOffset === chunk.length) {
        this.chunkIndex += 1
        this.chunkOffset = 0
      }
    }
  }

  private skipBytes(count: number): void {
    let remaining = count
    while (remaining > 0) {
      const chunk = this.chunks[this.chunkIndex]
      if (chunk === undefined) throw new Error('corrupt Zstandard session log: unexpected end of frame chunks')
      const take = Math.min(remaining, chunk.length - this.chunkOffset)
      remaining -= take
      this.chunkOffset += take
      this.cursorOffset += take
      if (this.chunkOffset === chunk.length) {
        this.chunkIndex += 1
        this.chunkOffset = 0
      }
    }
  }
}

/**
 * Compress one independently decodable, checksummed Zstandard frame.
 * @param input - JSONL bytes for a header or durable event batch.
 * @returns the complete encoded frame.
 */
export async function compressZstdFrame(input: Buffer | string): Promise<Buffer> {
  return zstdCompressAsync(input, CHECKSUM_OPTIONS)
}

/**
 * Decompress one complete frame and validate its checksum.
 * @param input - one structurally complete Zstandard frame.
 * @returns the frame plaintext.
 */
export async function decompressZstdFrame(input: Buffer): Promise<Buffer> {
  return zstdDecompressAsync(input)
}

/** Common lifecycle for interchangeable synchronous multi-frame decoders. */
export interface ZstdFrameDecoder {
  /**
   * Decode and checksum complete frames in source order. Each yielded buffer
   * remains valid only until the iterator advances to the next frame.
   * @param source - concatenated Zstandard frame bytes.
   * @param frames - structurally complete ranges within `source`.
   * @returns one plaintext buffer per frame.
   */
  decode(source: Buffer, frames: readonly ZstdFrameRange[]): Generator<Buffer, void, void>
  /** Release decoder-owned resources; repeated calls are harmless. */
  close(): void
}

/**
 * Select the shared private decoder when the running Node 24/26 shape is
 * compatible, otherwise preserve correctness with the public one-shot API.
 * @returns a synchronous decoder with an implementation-independent lifecycle.
 */
export function createZstdFrameDecoder(): ZstdFrameDecoder {
  return NodePrivateZstdFrameDecoder.create() ?? new PublicZstdFrameDecoder()
}

/**
 * Recover available plaintext from a structurally incomplete final frame.
 * `ZSTD_e_flush` deliberately suppresses final-frame and checksum completion;
 * callers must establish the torn frame boundary before using this helper.
 * @param input - available bytes from a known incomplete Zstandard frame.
 * @returns plaintext produced from the available input.
 */
export async function decompressZstdPrefix(input: Buffer): Promise<Buffer> {
  return zstdDecompressAsync(input, INCOMPLETE_FRAME_OPTIONS)
}
