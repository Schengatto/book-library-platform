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
  return `${links.appBaseUrl.replace(/\/+$/, "")}/me/loans`;
}

export function singleLine(value: string): string {
  return value.replace(/\p{Cc}+/gu, " ").trim();
}

export function bookLabel(book: { title: string; author: string }): string {
  return `"${singleLine(book.title)}" by ${singleLine(book.author)}`;
}
