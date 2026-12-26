import * as React from "react";

import { cn } from "@/lib/utils";

import { fieldBase } from "./input";

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  ref?: React.Ref<HTMLTextAreaElement>;
};

export function Textarea({ className, rows = 3, ...props }: TextareaProps) {
  return (
    <textarea
      rows={rows}
      className={cn(fieldBase, "min-h-20 resize-y py-2.5 leading-relaxed", className)}
      {...props}
    />
  );
}
