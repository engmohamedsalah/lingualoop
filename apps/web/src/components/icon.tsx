import type { SVGProps } from "react";

export type IconName =
  | "account"
  | "add"
  | "autoAwesome"
  | "classes"
  | "close"
  | "dashboard"
  | "delete"
  | "drag"
  | "edit"
  | "error"
  | "groups"
  | "home"
  | "items"
  | "lessons"
  | "levels"
  | "link"
  | "logout"
  | "menu"
  | "notifications"
  | "play"
  | "progress"
  | "quiz"
  | "replay"
  | "save"
  | "school"
  | "send"
  | "switch"
  | "timer"
  | "timerOff"
  | "tests"
  | "verified";

const paths: Record<IconName, string> = {
  account: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 2c-4.42 0-8 2.01-8 4.5V21h16v-2.5c0-2.49-3.58-4.5-8-4.5Z",
  add: "M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5Z",
  autoAwesome: "m12 2 1.3 4.2L17.5 7.5l-4.2 1.3L12 13l-1.3-4.2-4.2-1.3 4.2-1.3L12 2Zm6 10 .9 2.1L21 15l-2.1.9L18 18l-.9-2.1L15 15l2.1-.9L18 12ZM6 14l1.2 2.8L10 18l-2.8 1.2L6 22l-1.2-2.8L2 18l2.8-1.2L6 14Z",
  classes: "M4 3h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6l-2 2-2-2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 4v2h12V7H6Zm0 4v2h8v-2H6Z",
  close: "m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5Z",
  dashboard: "M3 3h8v8H3V3Zm10 0h8v5h-8V3ZM3 13h8v8H3v-8Zm10-3h8v11h-8V10Z",
  delete: "M7 21a2 2 0 0 1-2-2V6h14v13a2 2 0 0 1-2 2H7Zm-1-18h12l1 2H5l1-2Zm2 5v10h2V8H8Zm6 0v10h2V8h-2Z",
  drag: "M9 5h2v2H9V5Zm4 0h2v2h-2V5ZM9 11h2v2H9v-2Zm4 0h2v2h-2v-2ZM9 17h2v2H9v-2Zm4 0h2v2h-2v-2Z",
  edit: "m4 16.5 9.9-9.9 3.5 3.5-9.9 9.9H4v-3.5ZM19.7 7.8l-3.5-3.5L18.5 2 22 5.5l-2.3 2.3Z",
  error: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1 5h2v7h-2V7Zm0 9h2v2h-2v-2Z",
  groups: "M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm8-1a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8 14c-4 0-6 2-6 4.5V21h12v-2.5C14 16 12 14 8 14Zm8-.5c-.75 0-1.44.08-2.05.23 1.3 1.05 2.05 2.55 2.05 4.77V21h6v-2.5c0-2.76-2-5-6-5Z",
  home: "m12 3 9 8h-3v10h-5v-6h-2v6H6V11H3l9-8Z",
  items: "M4 3h16a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm3 4v2h10V7H7Zm0 4v2h10v-2H7Zm0 4v2h7v-2H7Z",
  lessons: "M4 3h7a3 3 0 0 1 3 3v13a3 3 0 0 0-3-3H4V3Zm16 0h-4v13.76c.61-.48 1.37-.76 2.2-.76H20V3Z",
  levels: "M4 18h5v3H4v-3Zm0-7h10v3H4v-3Zm0-7h16v3H4V4Z",
  link: "M10.6 13.4a1 1 0 0 1 0-1.4l4.6-4.6a3 3 0 1 1 4.2 4.2l-2.8 2.8-1.4-1.4 2.8-2.8a1 1 0 1 0-1.4-1.4L12 13.4a1 1 0 0 1-1.4 0Zm2.8-2.8a1 1 0 0 1 0 1.4l-4.6 4.6a3 3 0 1 1-4.2-4.2l2.8-2.8L8.8 11 6 13.8a1 1 0 1 0 1.4 1.4l4.6-4.6a1 1 0 0 1 1.4 0Z",
  logout: "M10 4H4v16h6v-2H6V6h4V4Zm4.59 3.59L16 6l6 6-6 6-1.41-1.59L18.17 13H9v-2h9.17l-3.58-3.41Z",
  menu: "M3 6h18v2H3V6Zm0 5h18v2H3v-2Zm0 5h18v2H3v-2Z",
  notifications: "M12 22a2.4 2.4 0 0 0 2.32-1.8H9.68A2.4 2.4 0 0 0 12 22Zm7-5-2-2v-4a5 5 0 0 0-4-4.9V4h-2v2.1A5 5 0 0 0 7 11v4l-2 2v1h14v-1Z",
  play: "M8 5v14l11-7L8 5Z",
  progress: "M4 19h16v2H2V3h2v16Zm3-3-1.4-1.4 4.2-4.2 3 3L18.2 8l1.4 1.4-6.8 6.8-3-3L7 16Z",
  quiz: "M5 3h14a2 2 0 0 1 2 2v16H3V5a2 2 0 0 1 2-2Zm6 13v2h2v-2h-2Zm1-10a4 4 0 0 0-4 4h2a2 2 0 1 1 3 1.73c-1.15.67-2 1.27-2 2.77h2c0-.52.2-.75 1-1.22A4 4 0 0 0 12 6Z",
  replay: "M12 5V2L7 7l5 5V8a5 5 0 1 1-4.58 7H4.26A8 8 0 1 0 12 5Z",
  save: "M5 3h12l4 4v14H3V5a2 2 0 0 1 2-2Zm2 2v5h10V5H7Zm1 9v5h8v-5H8Z",
  school: "m12 3 10 5-10 5L2 8l10-5Zm-6 8.5V16c0 2.21 2.69 4 6 4s6-1.79 6-4v-4.5l-6 3-6-3Z",
  send: "M2 3v7l15 2-15 2v7l21-9L2 3Z",
  switch: "M7 7h11l-3-3 1.4-1.4L21.8 8l-5.4 5.4L15 12l3-3H7V7Zm10 10H6l3 3-1.4 1.4L2.2 16l5.4-5.4L9 12l-3 3h11v2Z",
  timer: "M9 2h6v2H9V2Zm3 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16Zm-1 3v6h5v-2h-3V9h-2Z",
  timerOff: "m3.3 2 18.4 18.4-1.4 1.4-3.05-3.05A8 8 0 0 1 5.26 7.77L1.9 4.4 3.3 3ZM12 6a8 8 0 0 1 7.37 11.12l-1.6-1.6A5.96 5.96 0 0 0 12 8c-.63 0-1.24.1-1.8.27L8.58 6.65A7.94 7.94 0 0 1 12 6Zm-3-4h6v2H9V2Z",
  tests: "M5 3h14a2 2 0 0 1 2 2v16H3V5a2 2 0 0 1 2-2Zm2 4v2h7V7H7Zm0 4v2h10v-2H7Zm0 4v2h8v-2H7Z",
  verified: "m12 2 2.4 2.1 3.2-.2.7 3.1 2.7 1.7-1.3 2.9 1.3 2.9-2.7 1.7-.7 3.1-3.2-.2L12 22l-2.4-2.1-3.2.2-.7-3.1L3 15.3l1.3-2.9L3 9.5l2.7-1.7.7-3.1 3.2.2L12 2Zm-1 14.2 6.2-6.2-1.4-1.4-4.8 4.8-2.3-2.3-1.4 1.4L11 16.2Z",
};

export function Icon({ name, className, ...props }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="currentColor" {...props}>
      <path d={paths[name]} />
    </svg>
  );
}
