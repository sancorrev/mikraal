/** Hands a file over to whoever asked for it. The page keeps nothing: the browser only has it where they save it. */
export function saveFile(content: Blob, name: string) {
  const address = URL.createObjectURL(content);
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  link.click();
  // Once the download has taken it.
  setTimeout(() => URL.revokeObjectURL(address), 0);
}
