// Imagem escolhida pelo usuário como mascote. Fica só no aparelho (fora do repositório e do backup).
const KEY = 'lifing:mascote';
const SIZE = 256;

export function mascotImage() {
  const data = localStorage.getItem(KEY);
  return data?.startsWith('data:image/') ? data : null;
}

export const clearMascot = () => localStorage.removeItem(KEY);

// Recorta o quadrado central da imagem e reduz, para caber no armazenamento.
export async function saveMascot(file) {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  canvas.getContext('2d').drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();
  localStorage.setItem(KEY, canvas.toDataURL('image/webp', 0.9));
}
