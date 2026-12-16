import { Surface } from '@/components/common';
import { headingFont } from '@/theme/typography';
/** A plain reading page: the layout shared by About and Contact. */
export function InfoPage({ title, lead, children }) {
  return (
    <Surface component="article" aria-labelledby="info-title">
      <div className="u-px-16 u-sm-px-28 u-py-24 u-sm-py-32 u-max-width-760">
        <h1
          id="info-title"
          className="ad-body1 u-font-weight-700 u-font-size-1-625rem u-md-font-size-2rem u-line-height-1-35"
          style={{ fontFamily: headingFont }}
        >
          {title}
        </h1>
        <p data-color="text.secondary" className="ad-body1 u-mt-12 u-font-size-1-0625rem u-line-height-1-85">
          {lead}
        </p>
        {children}
      </div>
    </Surface>
  );
}
export function InfoSections({ sections }) {
  return (
    <>
      {sections.map((section) => (
        <section key={section.title} className="u-mt-32">
          <h2 className="ad-h5 u-mb-8">{section.title}</h2>
          {section.body.map((paragraph) => (
            <p key={paragraph} className="ad-body1 u-mt-8 u-line-height-1-85">
              {paragraph}
            </p>
          ))}
        </section>
      ))}
    </>
  );
}
