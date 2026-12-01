/**
 * Agent Interface — Assertions(Verify)。
 * 返回结构化结果,绝不抛出无结构错误。
 * 语义(assignment / membership)与几何(containment / overlap / band)严格分离。
 */
import { useGraphStore } from '../store/graphStore';
import { getAnnotationsDto, getNodesDto, getParticipantsDto, getStagesDto } from './queries';
import { nodeRect, rectsOverlap } from './geometry';
import { asOptionalString, asPayloadRecord, asString, asStringArray, asOptionalNumber, asBoolean } from './validation';
import type { AgentAssertionResult, AgentAssertionType } from './types';

function fail(
  assertion: AgentAssertionType,
  message: string,
  actual: unknown,
  expected: unknown,
): AgentAssertionResult {
  return { passed: false, assertion, actual, expected, message };
}

function pass(
  assertion: AgentAssertionType,
  actual: unknown,
  expected: unknown,
  message?: string,
): AgentAssertionResult {
  return { passed: true, assertion, actual, expected, message };
}

function requireNode(nodeId: string, assertion: AgentAssertionType): AgentAssertionResult | null {
  const n = getNodesDto().find((x) => x.id === nodeId);
  if (!n) {
    return fail(assertion, `节点不存在: ${nodeId}`, null, nodeId);
  }
  return null;
}

export function assertNodeExists(p: Record<string, unknown>): AgentAssertionResult {
  const nodeId = asString(p.nodeId, 'nodeId');
  return requireNode(nodeId, 'assertNodeExists') ?? pass('assertNodeExists', { id: nodeId }, nodeId);
}

export function assertEdgeExists(p: Record<string, unknown>): AgentAssertionResult {
  const edgeId = asString(p.edgeId, 'edgeId');
  const st = useGraphStore.getState();
  const exists = st.edges.some((e) => e.id === edgeId);
  return exists
    ? pass('assertEdgeExists', { id: edgeId }, edgeId)
    : fail('assertEdgeExists', `连线不存在: ${edgeId}`, null, edgeId);
}

export function assertParticipantAssignment(p: Record<string, unknown>): AgentAssertionResult {
  const nodeId = asString(p.nodeId, 'nodeId');
  const expected = asOptionalString(p.participantId, 'participantId') ?? null;
  const missing = requireNode(nodeId, 'assertParticipantAssignment');
  if (missing) return missing;
  const actual = getNodesDto().find((n) => n.id === nodeId)!.participantId;
  return actual === expected
    ? pass('assertParticipantAssignment', { nodeId, participantId: actual }, { participantId: expected })
    : fail('assertParticipantAssignment', '参与方语义不匹配', { participantId: actual }, { participantId: expected });
}

export function assertStageAssignment(p: Record<string, unknown>): AgentAssertionResult {
  const nodeId = asString(p.nodeId, 'nodeId');
  const expected = asOptionalString(p.stageId, 'stageId') ?? null;
  const missing = requireNode(nodeId, 'assertStageAssignment');
  if (missing) return missing;
  const actual = getNodesDto().find((n) => n.id === nodeId)!.stageId;
  return actual === expected
    ? pass('assertStageAssignment', { nodeId, stageId: actual }, { stageId: expected })
    : fail('assertStageAssignment', '阶段归属语义不匹配', { stageId: actual }, { stageId: expected });
}

export function assertNoOverlap(p: Record<string, unknown>): AgentAssertionResult {
  const st = useGraphStore.getState();
  const scoped = Array.isArray(p.nodeIds) ? asStringArray(p.nodeIds, 'nodeIds') : null;
  const rects = new Map<string, ReturnType<typeof nodeRect>>();
  for (const n of st.nodes) {
    if (n.hidden) continue;
    if (scoped && !scoped.includes(n.id)) continue;
    const r = nodeRect(n.id);
    if (r) rects.set(n.id, r);
  }
  const pairs = [...rects.entries()];
  for (let i = 0; i < pairs.length; i++) {
    for (let j = i + 1; j < pairs.length; j++) {
      const [aId, ar] = pairs[i];
      const [bId, br] = pairs[j];
      if (ar && br && rectsOverlap(ar, br)) {
        return fail('assertNoOverlap', '节点矩形重叠', { a: aId, b: bId, aRect: ar, bRect: br }, { overlaps: 0 });
      }
    }
  }
  return pass('assertNoOverlap', { overlappingPairs: 0, nodeCount: rects.size }, { overlaps: 0 });
}

export function assertNodePosition(p: Record<string, unknown>): AgentAssertionResult {
  const nodeId = asString(p.nodeId, 'nodeId');
  const x = asOptionalNumber(p.x, 'x');
  const y = asOptionalNumber(p.y, 'y');
  const tol = asOptionalNumber(p.tolerance, 'tolerance') ?? 0.5;
  const missing = requireNode(nodeId, 'assertNodePosition');
  if (missing) return missing;
  const dto = getNodesDto().find((n) => n.id === nodeId)!;
  const px = dto.position.x;
  const py = dto.position.y;
  const okX = x === undefined || Math.abs(px - x) <= tol;
  const okY = y === undefined || Math.abs(py - y) <= tol;
  if (okX && okY) {
    return pass('assertNodePosition', { nodeId, position: { x: px, y: py } }, { x, y, tolerance: tol });
  }
  return fail('assertNodePosition', '节点位置不匹配', { nodeId, position: { x: px, y: py } }, { x, y, tolerance: tol });
}

export function assertCompositeContains(p: Record<string, unknown>): AgentAssertionResult {
  const compositeId = asString(p.compositeId, 'compositeId');
  const contains = Array.isArray(p.childIds) ? asStringArray(p.childIds, 'childIds') : null;
  const missing = requireNode(compositeId, 'assertCompositeContains');
  if (missing) return missing;
  const dto = getNodesDto().find((n) => n.id === compositeId)!;
  if (!dto.isComposite) {
    return fail('assertCompositeContains', '节点不是 composite host', { isComposite: false }, { isComposite: true });
  }
  if (!contains || contains.length === 0) {
    return pass('assertCompositeContains', { compositeId, childIds: dto.childIds }, { childIds: contains ?? [] });
  }
  const absent = contains.filter((c) => !dto.childIds.includes(c));
  return absent.length === 0
    ? pass('assertCompositeContains', { compositeId, childIds: dto.childIds }, { childIds: contains })
    : fail('assertCompositeContains', 'composite 缺少子节点', { compositeId, missing: absent }, { childIds: contains });
}

export function assertNodeParent(p: Record<string, unknown>): AgentAssertionResult {
  const nodeId = asString(p.nodeId, 'nodeId');
  const expected = asOptionalString(p.compositeId, 'compositeId') ?? null;
  const missing = requireNode(nodeId, 'assertNodeParent');
  if (missing) return missing;
  const actual = getNodesDto().find((n) => n.id === nodeId)!.parentCompositeId;
  return actual === expected
    ? pass('assertNodeParent', { nodeId, parentCompositeId: actual }, { compositeId: expected })
    : fail(
        'assertNodeParent',
        '节点所属 composite 不匹配',
        { nodeId, parentCompositeId: actual },
        { compositeId: expected },
      );
}

export function assertGatewayType(p: Record<string, unknown>): AgentAssertionResult {
  const nodeId = asString(p.nodeId, 'nodeId');
  const type = asString(p.expectedType, 'expectedType');
  const missing = requireNode(nodeId, 'assertGatewayType');
  if (missing) return missing;
  const dto = getNodesDto().find((n) => n.id === nodeId)!;
  return dto.isGateway && dto.gatewayType === type
    ? pass('assertGatewayType', { nodeId, gatewayType: dto.gatewayType }, { type })
    : fail(
        'assertGatewayType',
        '网关类型不匹配',
        { nodeId, isGateway: dto.isGateway, gatewayType: dto.gatewayType },
        { type },
      );
}

export function assertEdgeArtifact(p: Record<string, unknown>): AgentAssertionResult {
  const edgeId = asString(p.edgeId, 'edgeId');
  const expectedKind = asOptionalString(p.kind, 'kind');
  const edge = getEdgesOf();
  const target = edge.find((e) => e.id === edgeId);
  if (!target) return fail('assertEdgeArtifact', '连线不存在', null, edgeId);
  const art = target.artifact;
  if (!art) return fail('assertEdgeArtifact', '连线没有中间产物', { edgeId }, { artifact: true });
  if (expectedKind && art.kind !== expectedKind) {
    return fail('assertEdgeArtifact', '中间产物类型不匹配', { edgeId, kind: art.kind }, { kind: expectedKind });
  }
  return pass('assertEdgeArtifact', { edgeId, artifact: art }, { kind: expectedKind ?? 'any' });
}

export function assertAnnotationExists(p: Record<string, unknown>): AgentAssertionResult {
  const id = asString(p.id, 'id');
  const content = asOptionalString(p.content, 'content');
  const title = asOptionalString(p.title, 'title');
  const found = getAnnotationsDto().find((a) => a.id === id);
  if (!found) return fail('assertAnnotationExists', '注释不存在', null, id);
  if (content !== undefined && found.content !== content) {
    return fail('assertAnnotationExists', '注释内容不匹配', { id, content: found.content }, { content });
  }
  if (title !== undefined && found.title !== title) {
    return fail('assertAnnotationExists', '注释标题不匹配', { id, title: found.title }, { title });
  }
  return pass('assertAnnotationExists', { id, title: found.title, content: found.content }, { id });
}

function getEdgesOf() {
  return useGraphStore.getState().edges.map((e) => ({
    id: e.id,
    artifact:
      e.data?.artifact && typeof e.data.artifact === 'object'
        ? {
            id: e.data.artifact.id,
            kind: e.data.artifact.kind,
            label: e.data.artifact.label,
            description: e.data.artifact.description,
          }
        : null,
  }));
}

const ASSERTIONS: Record<string, (p: Record<string, unknown>) => AgentAssertionResult> = {
  assertNodeExists,
  assertEdgeExists,
  assertParticipantAssignment,
  assertStageAssignment,
  assertNoOverlap,
  assertNodePosition,
  assertCompositeContains,
  assertNodeParent,
  assertGatewayType,
  assertEdgeArtifact,
  assertAnnotationExists,
};

export type { AgentAssertionResult };

/** payload 内必须含 type;可选嵌套。校验并执行。 */
export function runAssertion(payload: unknown): AgentAssertionResult {
  const o = asPayloadRecord(payload);
  const type = asString(o.type, 'type') as AgentAssertionType;
  const inner = o.payload && typeof o.payload === 'object' ? (o.payload as Record<string, unknown>) : o;
  const fn = ASSERTIONS[type];
  if (!fn) {
    return fail(type ?? 'assertNodeExists', `不支持的断言类型: ${type}`, type, Object.keys(ASSERTIONS));
  }
  const participants = getParticipantsDto();
  const stages = getStagesDto();
  void participants;
  void stages;
  return fn(inner);
}
