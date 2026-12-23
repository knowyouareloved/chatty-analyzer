/// <reference lib="webworker" />
import { transferables } from './compact';
import { handleRequest } from './pipeline';
import { isEngineRequest, type EngineEvent } from './protocol';
import { realCore } from './real-core';

// The engine worker: parsing and stats off the main thread. It holds no state between
// requests and has no access to storage or the network; it only answers messages.

const scope = self as unknown as DedicatedWorkerGlobalScope;

function post(event: EngineEvent): void {
  // Hand the big arrays over instead of copying them.
  if (event.type === 'imported') scope.postMessage(event, transferables(event.result.messages));
  else if (event.type === 'copy-written') scope.postMessage(event, event.result.pieces.map((piece) => piece.buffer));
  else if (event.type === 'copy-read') scope.postMessage(event, event.result.chats.flatMap((entry) => transferables(entry.messages)));
  else scope.postMessage(event);
}

scope.addEventListener('message', (message: MessageEvent<unknown>) => {
  if (isEngineRequest(message.data)) void handleRequest(realCore, message.data, post);
});

post({ type: 'ready' });
