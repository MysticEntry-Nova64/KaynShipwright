// Hold the File only for the current read, even when decoding or validation fails.
export function takeSelectedFile(input: HTMLInputElement) {
  const selectedFile = input.files?.[0];
  input.value = '';
  return selectedFile;
}
