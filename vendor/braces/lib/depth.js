'use strict';

// Bound all recursive walkers, including callers that supply their own AST.
// Parent/prev links are deliberately excluded from this traversal.
const MAX_DEPTH = 128;
const assertDepth = depth => {
  if (depth > MAX_DEPTH) {
    throw new SyntaxError(`Brace pattern nesting exceeds maximum depth (${MAX_DEPTH})`);
  }
};
const assertAstDepth = ast => {
  const pending = [{ node: ast, depth: 0 }];
  while (pending.length > 0) {
    const { node, depth } = pending.pop();
    assertDepth(depth);
    if (node && Array.isArray(node.nodes)) {
      for (const child of node.nodes) pending.push({ node: child, depth: depth + (child && Array.isArray(child.nodes) ? 1 : 0) });
    }
  }
};

module.exports = { MAX_DEPTH, assertDepth, assertAstDepth };
