import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";
const styles = cva("inline-flex items-center justify-center", { variants: { variant: { round: "round", glass: "glass", tool: "glass round" } } });
export function Button({
  asChild,
  variant,
  className,
  ...props
}: ComponentProps<"button"> & { asChild?: boolean; variant?: "round" | "glass" | "tool" }) {
  const Element = asChild ? Slot : "button";
  return <Element className={cn(styles({ variant }), className)} {...props} />;
}
