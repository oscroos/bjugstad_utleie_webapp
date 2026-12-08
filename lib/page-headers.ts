// The title and the line under it for each page behind a sidebar tab.
//
// Both the page and its loading skeleton read them from here, so the heading is
// already correct while the page loads and nothing shifts when the content arrives.

export type PageHeader = { title: string; subtitle: string };

export const PAGE_HEADERS = {
  "/avtaler": {
    title: "Avtaler",
    subtitle: "Alle leieavtaler samlet: hva som løper nå, hva som snart utløper og hva som er avsluttet.",
  },
  "/dokumenter": {
    title: "Dokumenter",
    subtitle: "Dokumenthotell, prosjektmapper og avrop samlet per kunde.",
  },
  "/maskiner": {
    title: "Maskiner",
    subtitle: "Velg maskiner og analyseoppsett for å se et samlet dashboard for drift, energi og utslipp.",
  },
  "/profil": {
    title: "Min profil",
    subtitle: "Dine kontoopplysninger og selskapene du er knyttet til.",
  },
  "/brukere": {
    title: "Brukeroversikt",
    subtitle: "Oversikt over alle brukere i portalen, inkludert registrerte telefonnumre som enda ikke har logget inn.",
  },
  "/kunder": {
    title: "Kundeoversikt",
    subtitle: "Oversikt over all kundedata, hentet fra Bjugstad API.",
  },
  "/aktivitet": {
    title: "Aktivitet",
    subtitle: "De siste innloggingene og endringene i portalen, med bruker, selskap og prosjekt.",
  },
  "/katalog": {
    title: "Katalog",
    subtitle: "Administrer massetyper og egendefinerte prosjektfelt for kundeportalen.",
  },
  "/telemetri": {
    title: "Telemetrienheter",
    subtitle: "Koble leverandør-ID eller IMEI til maskiner og følg mottaksstatus.",
  },
} as const satisfies Record<string, PageHeader>;

export type PageHeaderRoute = keyof typeof PAGE_HEADERS;
