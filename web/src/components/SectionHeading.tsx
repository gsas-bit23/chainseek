import React from "react";

interface SectionHeadingProps {
  index?: string;
  eyebrow: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
  align?: "left" | "center";
}

export const SectionHeading: React.FC<SectionHeadingProps> = ({
  index,
  eyebrow,
  title,
  description,
  className = "",
  align = "left",
}) => {
  return (
    <div className={`section-heading ${align === "center" ? "section-heading--center" : ""} ${className}`}>
      <div className="section-heading__meta mono">
        {index && <span className="section-heading__index">{index}</span>}
        <span className="section-heading__rule" aria-hidden="true" />
        <span>{eyebrow}</span>
      </div>
      <h2 className="section-heading__title">{title}</h2>
      {description && <p className="section-heading__desc">{description}</p>}
    </div>
  );
};
