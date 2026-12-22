// Answers of a pretend model provider, in the shape of its published types.

export const modelMessage = (change: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 'msg_1',
  type: 'message',
  role: 'assistant',
  model: 'the-model',
  stop_reason: 'end_turn',
  content: [{ type: 'text', text: '{"v":1,"lang":"en","headline":"h","sections":[]}' }],
  usage: { input_tokens: 3000, output_tokens: 2000 },
  ...change,
});
