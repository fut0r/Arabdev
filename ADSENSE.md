# AdSense on ArabDev

## Verify a deployment

1. Open [ads.txt](https://arabdev.site/ads.txt). The only seller record should match the publisher in `frontend/src/site.ts`, without the `ca-` prefix. The `google-adsense-account` meta tag in the page source uses the full ID.
2. In AdSense, confirm that the display, banner and two in-feed units and their layout keys match the publisher account. Leave Auto ads off for this domain if you want only these manual placements. The loader requests non-personalised ads once per document on the production origin when an eligible slot comes into view. Development and preview origins must make no ad requests.
3. Review the advertising partners and consent settings under Privacy & messaging. Configure the appropriate [Google consent solution](https://support.google.com/adsense/answer/13554116) for the regions you serve. [Non-personalised ads can still use cookies](https://support.google.com/adsense/answer/9042142). Keep [privacy disclosures](https://privacy.arabdev.site/en/#advertising) in sync with actual account settings.
4. Run `npm test` from `frontend`. The ad tests mock loading, errors, unfilled responses and slot selection. Never click your own ads or generate test traffic on live ads. An unfilled unit closes without a replacement. A rejected site can remain unfilled even with correct integration.

## Before requesting a review

- Check [the sitemap](https://arabdev.site/sitemap.xml), open a recent article signed out and verify its headings, examples and references with scripts disabled. Check a few URLs in Search Console. The sitemap omits empty lists and tag indexes that repeat a single preview. Individual public posts remain accessible.
- Read the public feed. Look for short test posts, broken sources, repeated announcements and material republished elsewhere. For each tutorial, verify the author's own explanation, reproducible example, expected result and references. Ask authors to clarify sourcing or rights where needed. Use the existing moderation tools for actual violations. Feature useful work from the community in the homepage selection.
- Article reading time, preview length and the number of distinct posts are ArabDev placement rules. They are not AdSense approval thresholds. Only Google can assess [originality and usefulness](https://support.google.com/adsense/answer/7299563) and [publisher content](https://support.google.com/publisherpolicies/answer/11112688).
- Check the public pages again after editorial changes. The publisher can then request a review from **AdSense → Sites → arabdev.site** when the issues are resolved.
