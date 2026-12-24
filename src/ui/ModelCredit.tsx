import { MODEL_CREDIT } from "@/constants/celebration";

const LINK_CLASS = "underline outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-brand-primary";

export default function ModelCredit() {
  return (
    <p className="pointer-events-auto text-xs text-text-secondary">
      <a className={LINK_CLASS} href={MODEL_CREDIT.sourceUrl} target="_blank" rel="noreferrer">
        {MODEL_CREDIT.title}
      </a>
      {` by ${MODEL_CREDIT.author} · `}
      <a className={LINK_CLASS} href={MODEL_CREDIT.licenseUrl} target="_blank" rel="noreferrer">
        {MODEL_CREDIT.license}
      </a>
      {" · 모자와 목도리 추가, 압축"}
    </p>
  );
}
