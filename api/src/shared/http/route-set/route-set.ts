import express, { Router, type Express, type Request, type RequestHandler, type Response } from "express";
import { accessChecksOf } from "./access";
import type { Operation, RouteInput } from "./operation";
import { createInputParser, type ParsedInput } from "./parse-input";

export interface MountedOperation {
  basePath: string;
  operation: Operation;
}

declare module "express-serve-static-core" {
  interface Locals {
    operation?: Operation;
    mountedOperations?: MountedOperation[];
  }
}

export interface RouteSlots {
  beforeParse?: RequestHandler[];
  afterParse?: RequestHandler[];
}

export type RouteHandler<DefinedOperation extends Operation> = (
  input: RouteInput<DefinedOperation>,
  request: Request,
  response: Response,
) => void | Promise<void>;

export interface RouteSet {
  router: Router;
  operations: readonly Operation[];
  route<DefinedOperation extends Operation>(
    operation: DefinedOperation,
    handler: RouteHandler<DefinedOperation>,
    slots?: RouteSlots,
  ): void;
  serveStatic(directory: string, beforeServe?: RequestHandler[]): void;
}

export interface ModuleManifest {
  basePath: string;
  tag?: string;
  operations: readonly Operation[];
}

function attachOperation(operation: Operation): RequestHandler {
  return (_request, response, next) => {
    response.locals.operation = operation;
    next();
  };
}

function parseRequest(operation: Operation, parsedInputs: WeakMap<Request, ParsedInput>): RequestHandler {
  const parseInput = createInputParser(operation);
  return (request, _response, next) => {
    const parsedInput = parseInput(request);
    if (operation.body && !operation.rawBody) {
      request.body = parsedInput.body;
    }
    parsedInputs.set(request, parsedInput);
    next();
  };
}

function invokeHandler<DefinedOperation extends Operation>(
  handler: RouteHandler<DefinedOperation>,
  parsedInputs: WeakMap<Request, ParsedInput>,
): RequestHandler {
  return async (request, response) => {
    const input = { ...parsedInputs.get(request), currentUser: request.currentUser } as RouteInput<DefinedOperation>;
    await handler(input, request, response);
  };
}

export function createRouteSet(): RouteSet {
  const router = Router();
  const operations: Operation[] = [];
  const parsedInputs = new WeakMap<Request, ParsedInput>();
  return {
    router,
    operations,
    route(operation, handler, slots = {}) {
      router[operation.method](operation.path, [
        attachOperation(operation),
        ...accessChecksOf(operation.access),
        ...(slots.beforeParse ?? []),
        parseRequest(operation, parsedInputs),
        ...(slots.afterParse ?? []),
        invokeHandler(handler, parsedInputs),
      ]);
      operations.push(operation);
    },
    serveStatic(directory, beforeServe = []) {
      router.use([...beforeServe, express.static(directory)]);
    },
  };
}

export function mountRouteSet(app: Express, basePath: string, routeSet: RouteSet): void {
  app.use(basePath, routeSet.router);
  const mountedOperations = app.locals.mountedOperations ?? [];
  mountedOperations.push(...routeSet.operations.map((operation) => ({ basePath, operation })));
  app.locals.mountedOperations = mountedOperations;
}
