/*
 * The ONLY place the coin details live. The page reads this at load.
 *
 * Launch morning:
 *   1. set `ca` to the contract address from Pons
 *   2. set `ponsUrl` to the coin's Pons page
 *   3. (optional) set `explorerBase` to the Robinhood Chain explorer token URL prefix,
 *      e.g. "https://<explorer-host>/token/". The page appends the CA.
 *   4. redeploy: ./deploy.sh   (from the price-index folder)
 *
 * While `ca` is null, the CA strip shows "launching today on Pons" and the
 * Copy / Buy / Explorer controls are disabled.
 */
window.COIN = {
  ticker: "PIDX",
  ca: null,
  ponsUrl: null,
  explorerBase: "https://robinhoodchain.blockscout.com/address/"
};

/* Social links. Leave null to hide the link (never point to a dead page). */
window.LINKS = {
  x: "https://x.com/LowFloatLabs",
  github: null
};
