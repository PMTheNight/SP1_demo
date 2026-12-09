
/* =====================================
   AU SMARTBIKE - SHARED NAVIGATION

   Icons: Lucide Icons Library
   Used by: Home, History, Wallet, Profile, Settings

   Keep the original navigation links,
   active states and translation keys.
===================================== */


/* =====================================
   1. NAVIGATION PAGES AND ICONS
===================================== */

const pages = [
    ["home", "Home", "house"],
    ["history", "My rides", "bike"],
    ["wallet", "Wallet", "wallet"],
    ["profile", "Profile", "user-round"]
];


/* =====================================
   2. INITIALIZE BOTTOM NAVIGATION
===================================== */

export function initializeNavigation() {

    // Find the bottom navigation element
    const nav = document.querySelector("[data-navigation]");

    // Stop if the current page has no navigation
    if (!nav) return;

    // Get the current page name from body data-page
    const current = document.body.dataset.page;

    // Prevent duplicate navigation items
    nav.replaceChildren();


    /* =====================================
       3. CREATE NAVIGATION ITEMS
    ===================================== */

    for (const [page, label, iconName] of pages) {

        // Create navigation link
        const link = document.createElement("a");

        // Keep the existing page links
        link.href = `${page}.html`;


        /* =====================================
           4. ACTIVE PAGE
        ===================================== */

        // Highlight the current page
        // Keep Settings grouped under Profile
        if (
            current === page ||
            (["settings", "help"].includes(current) && page === "profile")
        ) {
            link.classList.add("active");

            // Identify the current page for accessibility
            if (current === page) {
                link.setAttribute("aria-current", "page");
            }
        }


        /* =====================================
           5. CREATE LUCIDE ICON
        ===================================== */

        // Container for the navigation icon
        const iconWrap = document.createElement("span");

        iconWrap.className = "nav-icon-wrap";
        iconWrap.setAttribute("aria-hidden", "true");


        // Lucide icon placeholder
        const icon = document.createElement("i");

        icon.className = "nav-icon";

        // The Lucide library renders the correct icon
        icon.setAttribute("data-lucide", iconName);

        // Add icon to its container
        iconWrap.append(icon);


        /* =====================================
           6. CREATE NAVIGATION LABEL
        ===================================== */

        const text = document.createElement("small");

        // Default English label
        text.textContent = label;

        // Language translation support
        text.dataset.i18n =
            page === "history" ? "rides" : page;


        /* =====================================
           7. ADD ITEMS TO NAVIGATION
        ===================================== */

        // Add icon and label to link
        link.append(iconWrap, text);

        // Add link to bottom navigation
        nav.append(link);
    }


    /* =====================================
       8. INITIALIZE LUCIDE ICONS
    ===================================== */

    // Convert data-lucide elements into SVG icons
    if (window.lucide) {
        lucide.createIcons();
    } else {
        console.warn(
            "Lucide Icons library is not loaded."
        );
    }
}
