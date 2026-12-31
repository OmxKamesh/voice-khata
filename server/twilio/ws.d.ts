// Minimal typings for the parts of "ws" this server uses (no @types/ws installed).
declare module "ws" {
  import { EventEmitter } from "node:events";
  import type { Server as HttpServer, IncomingMessage } from "node:http";
  import type { Duplex } from "node:stream";
  export class WebSocket extends EventEmitter {
    constructor(url: string, options?: { headers?: Record<string, string> });
    static readonly OPEN: number;
    readonly OPEN: number;
    readonly readyState: number;
    send(data: string): void;
    close(): void;
    terminate(): void;
  }
  export class WebSocketServer extends EventEmitter {
    constructor(options: { noServer?: boolean; server?: HttpServer });
    handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer, cb: (ws: WebSocket) => void): void;
    close(): void;
  }
  export default WebSocket;
}
