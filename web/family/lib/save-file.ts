/** Hands a file to the browser's own «save». `name` never says who it is about. */
export function saveFile(file: Blob, name: string) {
  const address = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  link.click();
  // The browser has to start reading it before it is let go.
  setTimeout(() => URL.revokeObjectURL(address), 60_000);
}
