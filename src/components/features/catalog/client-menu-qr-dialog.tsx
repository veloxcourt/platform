"use client";

import { useEffect, useState } from "react";
import { Copy, Printer, QrCode } from "lucide-react";
import QRCode from "qrcode";
import { toast } from "sonner";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

import { QR_PRINT_LAYOUTS, printMenuQrSheet } from "./client-menu-qr-print";

function MenuShareButton({
  pathname,
  buttonLabel,
  title,
  description,
  clubName,
  printLead,
}: {
  pathname: string;
  buttonLabel: string;
  title: string;
  description: string;
  clubName: string;
  printLead: string;
}) {
  const [open, setOpen] = useState(false);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [printLayoutIndex, setPrintLayoutIndex] = useState(0);
  const href =
    open && typeof window !== "undefined"
      ? `${window.location.origin}${pathname}`
      : "";

  useEffect(() => {
    if (!href) return;
    let cancelled = false;
    void QRCode.toDataURL(href, {
      width: 1400,
      margin: 1,
      errorCorrectionLevel: "M",
    }).then((next) => {
      if (!cancelled) setDataUrl(next);
    });
    return () => {
      cancelled = true;
    };
  }, [href]);

  async function copy() {
    if (!href) return;
    try {
      await navigator.clipboard.writeText(href);
      toast.success("Enlace copiado");
    } catch {
      toast.error("No se pudo copiar el enlace");
    }
  }

  const printLayout =
    QR_PRINT_LAYOUTS[printLayoutIndex] ?? QR_PRINT_LAYOUTS[0];
  const printCopies = printLayout.cols * printLayout.rows;

  function printSheet() {
    if (!href || !dataUrl) return;
    try {
      printMenuQrSheet({
        cols: printLayout.cols,
        rows: printLayout.rows,
        clubName,
        title,
        lead: printLead,
        href,
        qrDataUrl: dataUrl,
      });
    } catch {
      toast.error("El navegador bloqueó la ventana de impresión");
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
      >
        <QrCode className="size-4" />
        {buttonLabel}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-3">
            {dataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={dataUrl}
                alt={`Código QR de ${title}`}
                className="size-56 rounded-md border bg-white p-2"
              />
            ) : (
              <div className="grid size-56 place-items-center rounded-md border text-sm text-muted-foreground">
                Generando QR…
              </div>
            )}
            <p className="w-full break-all text-center text-xs text-muted-foreground">
              {href}
            </p>
            <div className="flex w-full flex-col gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  Hoja A4 · margen 1,5 cm
                </p>
                <p className="text-xs text-muted-foreground">
                  {printCopies === 1 ? "1 código" : `${printCopies} códigos`}
                </p>
              </div>
              <div
                className="grid grid-cols-4 gap-1.5"
                role="group"
                aria-label="Códigos por hoja"
              >
                {QR_PRINT_LAYOUTS.map((layout, index) => {
                  const selected = index === printLayoutIndex;
                  return (
                    <Button
                      key={`${layout.cols}x${layout.rows}`}
                      type="button"
                      size="sm"
                      variant={selected ? "default" : "outline"}
                      aria-pressed={selected}
                      onClick={() => setPrintLayoutIndex(index)}
                    >
                      {layout.cols}×{layout.rows}
                    </Button>
                  );
                })}
              </div>
              <div className="flex w-full gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => void copy()}
                >
                  <Copy className="size-4" />
                  Copiar enlace
                </Button>
                {href ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className={cn(buttonVariants(), "flex-1")}
                  >
                    Abrir menú
                  </a>
                ) : null}
              </div>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={!href || !dataUrl}
                onClick={printSheet}
              >
                <Printer className="size-4" />
                Imprimir {printLayout.cols}×{printLayout.rows}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ClientMenuQrButton({
  clubSlug,
  clubName,
}: {
  clubSlug: string;
  clubName: string;
}) {
  return (
    <MenuShareButton
      pathname={`/menu/${clubSlug}`}
      buttonLabel="Menú clientes"
      title="Menú para clientes"
      description="El cliente escanea este código y ve los productos marcados en la columna Cliente. No hace falta iniciar sesión."
      clubName={clubName}
      printLead="Escaneá el código para ver el menú."
    />
  );
}

export function PriceMenuLinkButton({
  clubSlug,
  clubName,
}: {
  clubSlug: string;
  clubName: string;
}) {
  return (
    <MenuShareButton
      pathname={`/menu-precios/${clubSlug}`}
      buttonLabel="Enlace menú de precios"
      title="Menú de precios"
      description="Quien abre el enlace tiene que iniciar sesión. Ve solo el menú de precios, sin las pestañas del panel."
      clubName={clubName}
      printLead="Escaneá el código e iniciá sesión para ver el menú de precios."
    />
  );
}
