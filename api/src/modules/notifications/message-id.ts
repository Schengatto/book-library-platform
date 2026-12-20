const MESSAGE_ID_DOMAIN = "library.local";

export function jobIdFromEventKey(eventKey: string): string {
  return eventKey.replaceAll(":", ".");
}

export function messageIdFor(eventKey: string): string {
  return `<${jobIdFromEventKey(eventKey)}@${MESSAGE_ID_DOMAIN}>`;
}
