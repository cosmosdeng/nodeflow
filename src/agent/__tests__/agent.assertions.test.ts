import { beforeEach, describe, expect, it } from 'vitest';
import { executeAgentRequest } from '../executor';
import {
  AGENT_PROTOCOL_VERSION,
  type AgentAssertionResult,
  type AgentGraphState,
  type AgentRequestType,
} from '../types';
import { useGraphStore } from '../../store/graphStore';
import { setAgentTestCommandsEnabled } from '../capabilities';

interface AgentTestResult {
  success: boolean;
  data?: unknown;
  error?: { code?: string; message?: string };
}

async function act(type: AgentRequestType, payload?: unknown): Promise<AgentTestResult> {
  const r = await executeAgentRequest({
    protocolVersion: AGENT_PROTOCOL_VERSION,
    requestId: `r-${Math.random().toString(36).slice(2, 8)}`,
    type,
    payload,
  });
  return { success: r.success, data: r.data, error: r.error };
}

async function state(): Promise<AgentGraphState> {
  const r = await act('getGraphState');
  return r.data as AgentGraphState;
}

function assertResult(r: AgentTestResult): AgentAssertionResult | undefined {
  return r.data as AgentAssertionResult | undefined;
}

describe('Agent Interface — assertions(A8)', () => {
  beforeEach(async () => {
    setAgentTestCommandsEnabled(true);
    useGraphStore.setState({ agentRevision: 0, past: [], future: [] });
    const res = await act('reset');
    if (!res.success) throw new Error(`reset failed: ${JSON.stringify(res.error)}`);
    const seed = await act('seedFixture');
    if (!seed.success) throw new Error(`seedFixture failed: ${JSON.stringify(seed.error)}`);
    await act('arrange');
  });

  function byLabel(s: AgentGraphState, label: string) {
    const n = s.nodes.find((x) => x.label === label);
    if (!n) throw new Error(`missing ${label}`);
    return n;
  }

  it('语义断言:节点存在 / 参与方语义 / 阶段语义', async () => {
    const s = await state();
    const node = byLabel(s, 'Node 01');
    const participant = s.participants[0];

    const r1 = await act('assert', { type: 'assertNodeExists', nodeId: node.id });
    expect(assertResult(r1)?.passed).toBe(true);

    const r2 = await act('assert', {
      type: 'assertParticipantAssignment',
      nodeId: node.id,
      participantId: participant.id,
    });
    expect(r2.success).toBe(true);
    expect(assertResult(r2)?.passed).toBe(true);

    const stage = s.stages[0];
    const r3 = await act('assert', { type: 'assertStageAssignment', nodeId: node.id, stageId: stage.id });
    expect(assertResult(r3)?.passed).toBe(true);

    // 失败断言:结构化返回,不抛无结构异常
    const bad = await act('assert', {
      type: 'assertParticipantAssignment',
      nodeId: node.id,
      participantId: 'nope',
    });
    expect(bad.success).toBe(false);
    expect(bad.error?.code).toBe('ASSERT_NOT_PASSED');
  });

  it('位置断言 assertNodePosition', async () => {
    const s = await state();
    const n = byLabel(s, 'Node 03');
    const r = await act('assert', { type: 'assertNodePosition', nodeId: n.id, x: n.position.x, y: n.position.y });
    expect(assertResult(r)?.passed).toBe(true);
    const bad = await act('assert', { type: 'assertNodePosition', nodeId: n.id, x: 999999 });
    expect(bad.success).toBe(false);
    expect(bad.error?.code).toBe('ASSERT_NOT_PASSED');
  });
});
