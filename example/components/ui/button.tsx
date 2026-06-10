import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-wanted-2 whitespace-nowrap rounded-wanted-md text-wanted-body-sm font-semibold leading-wanted-body-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wanted-blue-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-wanted-blue-500 text-wanted-neutral-0 hover:bg-wanted-blue-600 active:bg-wanted-blue-700",
        destructive: "bg-wanted-danger-500 text-wanted-neutral-0 hover:bg-wanted-danger-600",
        outline:
          "border border-wanted-neutral-300 bg-wanted-neutral-0 text-wanted-neutral-900 hover:bg-wanted-neutral-50 active:bg-wanted-neutral-100",
        secondary: "bg-wanted-neutral-100 text-wanted-neutral-900 hover:bg-wanted-neutral-200",
        ghost: "text-wanted-neutral-700 hover:bg-wanted-neutral-100 active:bg-wanted-neutral-200",
        link: "text-wanted-blue-600 underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-wanted-4 py-wanted-2",
        sm: "h-9 rounded-wanted-sm px-wanted-3",
        lg: "h-12 rounded-wanted-lg px-wanted-6 text-wanted-body-md leading-wanted-body-md",
        icon: "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";
