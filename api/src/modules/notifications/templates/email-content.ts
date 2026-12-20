export interface EmailLinks {
  appBaseUrl: string;
}

export interface RenderedEmail {
  subject: string;
  text: string;
}

export function composeText(paragraphs: string[]): string {
  return `${paragraphs.join("\n\n")}\n`;
}

export function myLoansLink(links: EmailLinks): string {
  return `${links.appBaseUrl}/me/loans`;
}
