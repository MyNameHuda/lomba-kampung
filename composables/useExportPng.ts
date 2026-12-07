// Shared PNG export composable with lazy dynamic import of html2canvas (~410 KB raw).
// Prevents html2canvas from bloating initial JS bundles or SSR server bundles —
// it is only fetched on-demand when an admin clicks "Cetak" / "Image".
export function useExportPng() {
  async function downloadElementAsPng(el: HTMLElement, filename: string): Promise<void> {
    const { default: html2canvas } = await import("html2canvas");
    const canvas = await html2canvas(el, {
      backgroundColor: "#FFFFFF",
      scale: 2,
      useCORS: true,
      logging: false,
    });
    const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("Gagal render canvas");

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Delay revoke so Safari/Firefox finish initiating the blob download.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return { downloadElementAsPng };
}
