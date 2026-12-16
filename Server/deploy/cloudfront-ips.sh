#!/bin/bash
# Prints the Caddyfile's opening block that lists the servers of the content delivery network (Amazon CloudFront) that fetch pages
# from this server, from Amazon's own published list. Run it now and then (they change a few times a year) and paste the output over
# the block at the top of Caddyfile, then push. If a new address isn't in the list yet, nothing breaks: its visitors are just counted
# together by the invite-link page limit until the list is refreshed.
#   bash Server/deploy/cloudfront-ips.sh
set -euo pipefail
curl -fsS --max-time 60 https://ip-ranges.amazonaws.com/ip-ranges.json | python3 -c '
import sys, json
d = json.load(sys.stdin)
ips = sorted({p["ip_prefix"] for p in d["prefixes"] if p["service"] == "CLOUDFRONT_ORIGIN_FACING"}) \
    + sorted({p["ipv6_prefix"] for p in d["ipv6_prefixes"] if p["service"] == "CLOUDFRONT_ORIGIN_FACING"})
print("# The content delivery network (Amazon CloudFront) in front of the website passes the address of each visitor along; only these")
print("# servers of Amazon are believed about it (ip-ranges.amazonaws.com, CLOUDFRONT_ORIGIN_FACING, " + d["createDate"] + "; refresh: deploy/cloudfront-ips.sh)")
print("{")
print("\tservers {")
print("\t\ttrusted_proxies static " + " ".join(ips))
print("\t\ttrusted_proxies_strict")
print("\t}")
print("\t# The network fetches pages over plain http under the real name (momento.hexarch.org) too; Caddy must answer that, not send it")
print("\t# back to https (which the network would fetch again, forever). Visitors still get https from the network itself.")
print("\tauto_https disable_redirects")
print("}")
'
