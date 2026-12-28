import {
  Bold,
  Code,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  SquareCode,
} from "lucide-react";

import type { MarkdownEdit, ToolbarTool } from "./types";

const BOLD: MarkdownEdit = {
  kind: "wrap",
  before: "**",
  after: "**",
  placeholder: "թավ տեքստ",
};
const ITALIC: MarkdownEdit = {
  kind: "wrap",
  before: "_",
  after: "_",
  placeholder: "շեղ տեքստ",
};
const LINK: MarkdownEdit = { kind: "link", placeholder: "հղման տեքստ" };

export const TOOLBAR_TOOLS: ToolbarTool[] = [
  { icon: Heading2, label: "Վերնագիր", edit: { kind: "line", prefix: "## " } },
  {
    icon: Heading3,
    label: "Ենթավերնագիր",
    edit: { kind: "line", prefix: "### " },
  },
  {
    icon: Bold,
    label: "Թավ (⌘B)",
    edit: BOLD,
  },
  {
    icon: Italic,
    label: "Շեղ (⌘I)",
    edit: ITALIC,
  },
  {
    icon: Link2,
    label: "Հղում (⌘K)",
    edit: LINK,
  },
  { icon: List, label: "Ցուցակ", edit: { kind: "line", prefix: "- " } },
  {
    icon: ListOrdered,
    label: "Համարակալված ցուցակ",
    edit: { kind: "line", prefix: "1. " },
  },
  { icon: Quote, label: "Մեջբերում", edit: { kind: "line", prefix: "> " } },
  {
    icon: Code,
    label: "Կոդ տողում",
    edit: { kind: "wrap", before: "`", after: "`", placeholder: "code" },
  },
  {
    icon: SquareCode,
    label: "Կոդի բլոկ",
    edit: {
      kind: "wrap",
      before: "```\n",
      after: "\n```",
      placeholder: "code",
    },
  },
];

/** ⌘/Ctrl + key shortcuts inside the editor */
export const SHORTCUTS: Record<string, MarkdownEdit> = {
  b: BOLD,
  i: ITALIC,
  k: LINK,
};
