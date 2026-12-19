import * as React from 'react';

// Only screen artwork receives the monochrome treatment. Printed sheets
// consume the same SVG directly and keep its original colors.
export default function BrandLogo({ header = false }: { header?: boolean }) {
  return <img className="makerspace-logo" src="/assets/FilledLaserableLogo.svg"
    alt={header ? 'Manchester Makerspace' : ''}
    style={{ display: 'block', width: '100%', height: header ? 60 : 200, paddingBlock: header ? 4 : 0,
      objectFit: 'contain', objectPosition: header ? 'left center' : 'center' }} />;
}
