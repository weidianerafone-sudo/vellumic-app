import clsx, { type ClassValue } from "clsx";

/** Join class names, skipping empty / false values. */
export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}
