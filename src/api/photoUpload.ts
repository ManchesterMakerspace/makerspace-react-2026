export async function photoUpload(file: File, uploadId: string) {
  const imageBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onabort = reader.onerror = () => reject(new Error("Unable to read image."));
    reader.readAsDataURL(file);
  });
  return { imageBase64, uploadId };
}
