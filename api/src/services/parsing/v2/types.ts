export type RawLine = {
  text: string;
  bullet: boolean | null;
  x: number;
  textX: number;
  colX: number;
  size: number;
  bold: boolean;
  page: number;
  y: number;
  lineHeight: number;
};

export type ExtractedLine = {
  id: number;
  text: string;
  bullet: boolean;
  bold: boolean;
  caps: boolean;
  sizeRel: -1 | 0 | 1;
  indentLevel: number;
  x: number;
  textX: number;
  size: number;
  page: number;
  y: number;
  lineHeight: number;
};

export type ExtractedDocument = {
  lines: ExtractedLine[];
  links: string[];
  pageCount: number;
  source: "pdf" | "docx";
};
