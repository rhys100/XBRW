import {readFileSync} from "node:fs";
import {join} from "node:path";

import appConfig from "@/app.json";
import vercelConfig from "@/vercel.json";

const wellKnown = (name: string) => join(process.cwd(), "public/.well-known", name);
const {ios, android} = appConfig.expo;

// Fork (ccc/main): xbrw.app's Android association file names upstream's package
// and signing key, so this build cannot verify a claim on its links and makes none.
it("makes no Android claim on upstream's import page", () => {
    expect(ios.associatedDomains).toEqual(["applinks:xbrw.app"]);
    expect(android).not.toHaveProperty("intentFilters");
});

it("leaves upstream's Android association naming upstream's app and the key its published APK is signed with", () => {
    // Read off XBRWplusplus-2.2.0-android.apk. A preview build is signed with
    // another key and does not open these links by itself.
    const [link] = JSON.parse(readFileSync(wellKnown("assetlinks.json"), "utf8"));

    expect(link.relation).toEqual(["delegate_permission/common.handle_all_urls"]);
    expect(link.target.package_name).toBe("com.hessius.xbrwplusplus");
    expect(link.target.sha256_cert_fingerprints.map(
        (print: string) => print.replace(/:/g, "").toLowerCase()
    )).toEqual(["b003f18b1e4d7bf280edac00484d22e8cd1018a22da0da7ec8623b0647f93f98"]);
});

it("serves both files as JSON, which Apple's has no extension to say", () => {
    expect(vercelConfig.headers.map(({source, headers}) => [source, headers[0].value])).toEqual([
        ["/.well-known/apple-app-site-association", "application/json"],
        ["/.well-known/assetlinks.json", "application/json"]
    ]);
});

it("names this app to Apple, for the import page alone", () => {
    const {applinks} = JSON.parse(readFileSync(wellKnown("apple-app-site-association"), "utf8"));

    expect(applinks.details).toEqual([{
        appIDs: [`A5J788W4Q9.${ios.bundleIdentifier}`],
        components: [{"/": "/import"}, {"/": "/import/"}]
    }]);
});
