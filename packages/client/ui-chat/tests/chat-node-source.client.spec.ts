import { describe, expect, it, vi } from 'vitest'
import type {
  ChatConversationViewNode, ChatNodeSource,
} from '@deepseek-ai/dsh-client-ui-chat/client'
import type {
  ConversationLocationDataStore, ConversationTimelineSnapshot, ConversationTurnDataMap,
} from '@deepseek-ai/dsh-client-ui-conversation/client'
import { ChatSnapshotBuilder } from '../src/client/conversation-nodes/chat-snapshot-builder.ts'

const timeline: ConversationTimelineSnapshot = { turnOrder: [], turns: new Map() }
const emptyTurnData: ConversationLocationDataStore<ConversationTurnDataMap> = {
  get: () => undefined,
  source: () => ({ getSnapshot: () => undefined, subscribe: () => () => {} }),
}

function userNode(index: number, text = `message ${String(index)}`): ChatConversationViewNode {
  return {
    key: `user:${String(index)}`,
    id: String(index),
    target: 'chat',
    kind: 'user',
    anchorSeq: index,
    location: { kind: 'session' },
    visibility: 'visible',
    data: {
      kind: 'user',
      messageId: `message-${String(index)}`,
      seq: index,
      time: index,
      content: [{ type: 'text', text }],
      source: null,
    },
  }
}

describe('Chat Node keyed sources', () => {
  it('provides ordered projected Nodes and previous values to grouping', () => {
    const builder = new ChatSnapshotBuilder()
    const user = userNode(1)
    const snapshot = builder.replace({ nodes: [user], timeline })
    const initial = builder.groupInput()
    expect(initial.kind).toBe('replace')
    expect(initial.order).toBe(snapshot.order)
    expect(initial.readNode(initial.order[0]!)).toBe(user)
    expect(initial.readPosition(initial.order[0]!)).toEqual({ turn: undefined, previous: undefined, next: undefined })
    expect(initial.readTurn(7)).toEqual([])
    const context: ChatConversationViewNode = {
      key: 'context:2', kind: 'context', id: '2', target: 'chat', anchorSeq: 2,
      location: { kind: 'session' }, visibility: 'visible',
      data: {
        kind: 'context', seq: 2, time: 2, content: [],
        source: { kind: 'skill-invocation', name: 'demo', form: 'instructions' },
      },
    }
    const next = builder.apply({ upserts: [context], timeline, changedTurns: [7] })
    const input = builder.groupInput()
    if (input.kind !== 'apply') throw new Error('expected apply')
    expect(input.order).toBe(next.order)
    expect(input.changedTurns).toEqual([7])
    expect(input.changedTurnOrders).toEqual([])
    expect(input.readPosition(context.key as typeof input.order[number])).toEqual({ turn: undefined, previous: user.key, next: undefined })
    expect(input.readPosition('missing' as typeof input.order[number])).toBeUndefined()
    expect(input.changes.find(change => change.current.key === user.key)).toEqual({
      previous: user, current: next.nodes.get(user.key),
    })
    expect(next.nodes.get(user.key)?.data).toMatchObject({ skillNames: ['demo'] })
    expect(input.changes.find(change => change.current.key === context.key)).toEqual({ previous: undefined, current: context })
    builder.apply({ upserts: [], timeline })
    expect(builder.groupInput()).toMatchObject({ kind: 'apply', changes: [], changedTurns: [], changedTurnOrders: [] })
    expect(builder.groupInput().order).toBe(next.order)
  })

  it('notifies only the updated key among 4,000 mounted sources', () => {
    const builder = new ChatSnapshotBuilder()
    const nodes = Array.from({ length: 4_000 }, (_, index) => userNode(index + 1))
    const initial = builder.replace({ nodes, timeline })
    const listeners = nodes.map(() => vi.fn())
    const sources: ChatNodeSource[] = nodes.map((node, index) => {
      const source = initial.nodes.source(node.key)
      source.subscribe(listeners[index]!)
      return source
    })

    const target = 2_347
    const changed = userNode(target + 1, 'streamed update')
    const next = builder.apply({ upserts: [changed], timeline })

    expect(listeners[target]).not.toHaveBeenCalled()
    builder.publish()

    expect(listeners[target]).toHaveBeenCalledOnce()
    expect(listeners.reduce((count, listener) => count + listener.mock.calls.length, 0)).toBe(1)
    expect(next.nodes.source(changed.key)).toBe(sources[target])
    expect(next.nodes.get(changed.key)).toBe(changed)
  })

  it('prunes removed node and turn-kind sources when idle while keeping active subscribers notified', () => {
    const builder = new ChatSnapshotBuilder()
    const turnLocation = {
      kind: 'turn' as const,
      turn: { turn: 1, start: undefined, end: undefined, status: 'open' as const, steps: [], data: emptyTurnData },
    }
    const n1: ChatConversationViewNode = { ...userNode(1), location: turnLocation }
    const n2: ChatConversationViewNode = { ...userNode(2), location: turnLocation }
    const initial = builder.replace({ nodes: [n1, n2], timeline })
    const sourcesMap = Reflect.get(initial.nodes, 'sources') as Map<string, unknown>
    const processSourcesMap = Reflect.get(initial.nodes, 'processSources') as Map<string, unknown>
    const bottomSourcesMap = Reflect.get(initial.nodes, 'bottomSources') as Map<string, unknown>
    const turnKindsMap = Reflect.get(initial.nodes, 'turnKinds') as Map<number, Map<string, unknown>>

    // Create idle sources for n1 and active subscribers for n2 + turn 1 user kind.
    initial.nodes.source(n1.key)
    initial.nodes.processSource(n1.key)
    initial.nodes.bottomSource(n1.key)
    const n2Listener = vi.fn()
    const turnListener = vi.fn()
    const n2Source = initial.nodes.source(n2.key)
    const unsubN2 = n2Source.subscribe(n2Listener)
    const turnSource = initial.nodes.turnDataSource(1, 'user')
    const unsubTurn = turnSource.subscribe(turnListener)
    expect(sourcesMap.size).toBe(2)
    expect(processSourcesMap.size).toBe(1)
    expect(bottomSourcesMap.size).toBe(1)
    expect(turnKindsMap.has(1)).toBe(true)

    // Replacing with an empty window prunes idle n1 sources immediately,
    // while keeping active n2 and turn-kind subscribers alive until publish + unsubscribe.
    builder.replace({ nodes: [], timeline })
    expect(sourcesMap.has(n1.key)).toBe(false)
    expect(processSourcesMap.has(n1.key)).toBe(false)
    expect(bottomSourcesMap.has(n1.key)).toBe(false)
    expect(sourcesMap.has(n2.key)).toBe(true)
    expect(turnKindsMap.has(1)).toBe(true)

    builder.publish()
    expect(n2Listener).toHaveBeenCalledOnce()
    expect(n2Source.getSnapshot()).toBeUndefined()
    expect(turnListener).toHaveBeenCalledOnce()
    expect(turnSource.getSnapshot()).toEqual([])

    unsubN2()
    unsubTurn()
    expect(sourcesMap.size).toBe(0)
    expect(turnKindsMap.size).toBe(0)
  })

  it('delegates stale pruned node and turn-kind handles to live replacements without clobbering them', () => {
    const builder = new ChatSnapshotBuilder()
    const turnLocation = {
      kind: 'turn' as const,
      turn: { turn: 1, start: undefined, end: undefined, status: 'open' as const, steps: [], data: emptyTurnData },
    }
    const n1: ChatConversationViewNode = { ...userNode(1, 'v1'), location: turnLocation }
    const initial = builder.replace({ nodes: [n1], timeline })
    builder.publish()

    // Component A obtains idle handles, then the node is removed (pruning both).
    const staleNodeHandle = initial.nodes.source(n1.key)
    const staleTurnHandle = initial.nodes.turnDataSource(1, 'user')
    builder.replace({ nodes: [], timeline })
    builder.publish()

    // Node is re-added and Component B subscribes to the new live handles.
    const n1Readded: ChatConversationViewNode = { ...userNode(1, 'v2'), location: turnLocation }
    const readded = builder.replace({ nodes: [n1Readded], timeline })
    builder.publish()
    const liveNodeListener = vi.fn()
    const liveTurnListener = vi.fn()
    const unsubLiveNode = readded.nodes.source(n1.key).subscribe(liveNodeListener)
    const unsubLiveTurn = readded.nodes.turnDataSource(1, 'user').subscribe(liveTurnListener)

    // Component A subscribes via the stale handles; both listeners must receive subsequent updates
    // and staleTurnHandle.getSnapshot() must read the live populated collection.
    const staleNodeListener = vi.fn()
    const staleTurnListener = vi.fn()
    const unsubStaleNode = staleNodeHandle.subscribe(staleNodeListener)
    const unsubStaleTurn = staleTurnHandle.subscribe(staleTurnListener)
    expect(staleTurnHandle.getSnapshot()).toHaveLength(1)

    const n1Updated: ChatConversationViewNode = { ...userNode(1, 'v3'), location: turnLocation }
    builder.apply({ upserts: [n1Updated], timeline })
    builder.publish()

    expect(liveNodeListener).toHaveBeenCalledOnce()
    expect(staleNodeListener).toHaveBeenCalledOnce()
    expect(liveTurnListener).toHaveBeenCalledOnce()
    expect(staleTurnListener).toHaveBeenCalledOnce()
    unsubLiveNode()
    unsubLiveTurn()
    unsubStaleNode()
    unsubStaleTurn()
  })
})
