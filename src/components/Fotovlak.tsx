import { cn } from "@/lib/utils";

type Props = { src: string | null; alt: string; placeholder: string; className?: string };

/** Toont de foto, of zolang die er niet is een neutraal vlak in huisstijl (geen stockfoto). */
const Fotovlak = ({ src, alt, placeholder, className }: Props) => {
  if (src) {
    return <img src={src} alt={alt} loading="lazy" className={cn("block h-full w-full rounded-2xl object-cover", className)} />;
  }
  return (
    <div
      aria-hidden="true"
      data-placeholder={placeholder}
      className={cn("flex items-center justify-center rounded-2xl bg-roze p-4 text-center font-semibold text-gedempt", className)}
    >
      {import.meta.env.DEV ? placeholder : null}
    </div>
  );
};

export default Fotovlak;
