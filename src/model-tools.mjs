const CONTAINER = /^cntr_[A-Za-z0-9_-]{1,240}$/;

export function answerMessages(body) {
  const messages = (Array.isArray(body?.output) ? body.output : [])
    .filter(item => item?.type === 'message' && item.role === 'assistant');
  const final = messages.filter(item => item.phase === 'final_answer');
  return final.length ? final : messages.filter(item => item.phase === undefined || item.phase === null);
}

// Only provider tool records establish provenance; annotations never authorize themselves.
export function executionTrace(body) {
  const output = Array.isArray(body?.output) ? body.output : [];
  const calls = output.filter(item => item && ['code_interpreter_call', 'shell_call'].includes(item.type));
  const containerIds = new Set();
  let accounted = true;
  for (const call of calls) {
    const container = call.type === 'code_interpreter_call' ? call.container_id
      : call.environment?.type === 'container_reference' ? call.environment.container_id : null;
    if (CONTAINER.test(container || '')) containerIds.add(container);
    else accounted = false;
    const terminal = call.type === 'code_interpreter_call' ? ['completed', 'failed', 'cancelled']
      : ['completed', 'incomplete'];
    if (!terminal.includes(call.status)) accounted = false;
  }
  return { calls: calls.length, containerIds, accounted };
}
