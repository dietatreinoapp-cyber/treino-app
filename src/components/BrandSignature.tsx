import signature from "@/assets/logo-caio-correa-goulart.webp.asset.json";

/** Full wordmark, or — when a name is given — only the "C" symbol followed by that name. */
export function BrandSignature({ name }: { name?: string | undefined }) {
  if (name) return (
    <div className="brand-signature flex items-center gap-3">
      <div className="brand-signature-symbol"><img src={signature.url} width={768} height={178} alt="Caio Correa Goulart" /></div>
      <span className="font-display min-w-0 break-words text-2xl leading-tight text-foreground brand-signature-name">{name}</span>
    </div>
  );
  return (
    <div className="brand-signature">
      <img className="brand-signature-art" src={signature.url} width={768} height={178} alt="Caio Correa Goulart — Nutrição Esportiva e Clínica" />
    </div>
  );
}
