# Company logos

Put each company's logo image in this folder, then point to it from
`src/config.js` with `logo: 'logos/<file name>'`. Example:

    {id: 'acme', name: 'Acme', color: '#e5487a', layout: 'small', logo: 'logos/acme.png'},

- Formats: PNG, SVG, JPG or WebP. A square image, at least 128 × 128 pixels, with a
  transparent or white background looks best. Keep it under ~200 KB.
- You can also use a full web link instead of a file: `logo: 'https://example.com/logo.png'`.
- No logo? The building shows the company's initials in its colour instead.
