import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { detectarMatricula } from './matricula';

GlobalWorkerOptions.workerSrc = workerUrl;

export async function leerMatricula(file) {
  const task = getDocument({ data: await file.arrayBuffer(), isEvalSupported: false });
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 1 });
    const { items } = await page.getTextContent();
    return detectarMatricula(items.filter(item => item.str?.trim()).map(({ str, transform }) => {
      const [x, y] = viewport.convertToViewportPoint(transform[4], transform[5]);
      return { text: str.trim(), x: x / viewport.width, y: y / viewport.height };
    }));
  } finally {
    await task.destroy();
  }
}
