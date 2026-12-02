"use client";
// 블로그 · 위키식 편집기 — 보이는 그대로 편집(WYSIWYG)하면서 저장은 마크다운.
// MCP(Claude) · 작성 가이드 목차 검사 · 수정 이력 비교가 모두 마크다운 기준이라 저장 형식은 그대로 둔다.
import "@mdxeditor/editor/style.css";
import {
  BlockTypeSelect,
  BoldItalicUnderlineToggles,
  CreateLink,
  DiffSourceToggleWrapper,
  InsertImage,
  InsertTable,
  InsertThematicBreak,
  ListsToggle,
  MDXEditor,
  Separator,
  UndoRedo,
  diffSourcePlugin,
  headingsPlugin,
  imagePlugin,
  linkDialogPlugin,
  linkPlugin,
  listsPlugin,
  markdownShortcutPlugin,
  quotePlugin,
  tablePlugin,
  thematicBreakPlugin,
  toolbarPlugin,
  type MDXEditorMethods,
} from "@mdxeditor/editor";
import { useRef } from "react";
import { uploadImage } from "@/lib/upload";
import { cleanMarkdown } from "@/lib/mdClean";

// 도구 막대 · 대화상자 한글화 (기본 문구 → 한글)
const KO: Record<string, string> = {
  Undo: "되돌리기",
  Redo: "다시 실행",
  Bold: "굵게",
  Italic: "기울임",
  Underline: "밑줄",
  "Remove bold": "굵게 해제",
  "Remove italic": "기울임 해제",
  "Remove underline": "밑줄 해제",
  "Bulleted list": "글머리표",
  "Numbered list": "번호 목록",
  "Check list": "체크 목록",
  "Create link": "링크",
  "Insert image": "이미지 넣기",
  "Insert table": "표 넣기",
  "Insert thematic break": "구분선",
  "Select block type": "문단 형식",
  "Block type": "문단 형식",
  Paragraph: "본문",
  Quote: "인용",
  "Heading 1": "제목 1",
  "Heading 2": "소제목 (##)",
  "Heading 3": "작은 제목 (###)",
  "Heading 4": "제목 4",
  "Heading 5": "제목 5",
  "Heading 6": "제목 6",
  "Rich text": "보이는 대로",
  "Diff mode": "바뀐 곳",
  Source: "마크다운",
  "Upload an image from your device:": "내 기기에서 이미지 올리기:",
  "Or add an image from an URL:": "또는 이미지 주소:",
  "Alt:": "설명:",
  "Title:": "제목:",
  Save: "넣기",
  Cancel: "취소",
  "Image URL": "이미지 주소",
  "URL:": "주소:",
  "Anchor text:": "글자:",
  "Edit link URL": "링크 고치기",
  "Remove link": "링크 지우기",
  "Copy to clipboard": "복사",
  "Insert a row above": "위에 줄 넣기",
  "Insert a row below": "아래에 줄 넣기",
  "Insert a column to the left of this one": "왼쪽에 칸 넣기",
  "Insert a column to the right of this one": "오른쪽에 칸 넣기",
  "Delete this row": "이 줄 지우기",
  "Delete this column": "이 칸 지우기",
  "Delete table": "표 지우기",
  "Align left": "왼쪽 정렬",
  "Align center": "가운데 정렬",
  "Align right": "오른쪽 정렬",
};

export default function RichEditor({ markdown, diffMarkdown, onChange }: { markdown: string; diffMarkdown: string; onChange: (md: string) => void }) {
  const ref = useRef<MDXEditorMethods>(null);
  // 개발 중 확인용: 편집기가 내보내는 마크다운
  if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") (window as unknown as { __richMd?: () => string }).__richMd = () => ref.current?.getMarkdown() ?? "";
  return (
    <MDXEditor
      ref={ref}
      className="rich"
      contentEditableClassName="prose article-prose rich-body"
      markdown={markdown}
      onChange={(md) => onChange(cleanMarkdown(md))}
      translation={(_key, defaultValue, interpolations) => {
        let s = KO[defaultValue] ?? defaultValue;
        if (interpolations) for (const [k, v] of Object.entries(interpolations)) s = s.replace(`{{${k}}}`, String(v));
        return s;
      }}
      plugins={[
        headingsPlugin({ allowedHeadingLevels: [2, 3, 4] }),
        listsPlugin(),
        quotePlugin(),
        thematicBreakPlugin(),
        linkPlugin(),
        linkDialogPlugin(),
        tablePlugin(),
        imagePlugin({ imageUploadHandler: uploadImage }),
        markdownShortcutPlugin(),
        diffSourcePlugin({ viewMode: "rich-text", diffMarkdown }),
        toolbarPlugin({
          toolbarClassName: "rich-toolbar",
          toolbarContents: () => (
            <DiffSourceToggleWrapper options={["rich-text", "source", "diff"]}>
              <UndoRedo />
              <Separator />
              <BlockTypeSelect />
              <BoldItalicUnderlineToggles />
              <Separator />
              <ListsToggle options={["bullet", "number"]} />
              <CreateLink />
              <Separator />
              <InsertImage />
              <InsertTable />
              <InsertThematicBreak />
            </DiffSourceToggleWrapper>
          ),
        }),
      ]}
    />
  );
}
