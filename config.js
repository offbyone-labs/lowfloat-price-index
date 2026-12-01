/*
 * The ONLY place the coin details live. The page reads this at load.
 *
 * Launch day, one command (sets ca + ponsUrl, deploys, checks, commits):
 *   ./scripts/set-ca.sh 0xYOURCONTRACTADDRESS
 * By hand: set `ca` and `ponsUrl` (https://ponsfamily.com/launchpad/<ca>), then ./deploy.sh
 *
 * While `ca` is null, the CA strip shows "launching today on Pons" and the
 * Copy / Buy / Explorer controls are disabled. `explorerBase` + ca = explorer link.
 */
window.COIN = {
  ticker: "PIDX",
  ca: "0x633658ae61db1c5faa146f20d364d4b09f19beb5",
  ponsUrl: "https://ponsfamily.com/launchpad/0x633658ae61db1c5faa146f20d364d4b09f19beb5",
  explorerBase: "https://robinhoodchain.blockscout.com/address/"
};

/* Social links. Leave null to hide the link (never point to a dead page). */
window.LINKS = {
  x: "https://x.com/LowFloatLabs",
  github: "https://github.com/offbyone-labs/lowfloat-price-index"
};
