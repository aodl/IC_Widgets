# Browse registered subnets in Subnet Details

Direct entry in [PR #49](https://github.com/aodl/IC_Widgets/pull/49) removes the dashboard-editing step. It still asks visitors to bring a subnet principal. This increment adds an explicit **Browse registered subnets** action inside the same independent or composed Subnet Details widget. Choose a principal from the list, then use **Load subnet** to inspect its membership and topology. Entering or pasting a principal still works.

Reviewer handles browsing as a foreground request using the existing admission, Registry resolver, cache and provenance. It resolves Registry head and reads the pinned subnet list. The result contains only the listed principals with the pin and observation time. It does not fetch each subnet record, each node, or any proposal. A later inspection obtains its own current snapshot and keeps its own pin. The connected subnet input continues to take precedence and hides the manual controls when supplied. Older Reviewers can still accept direct entry.

The call starts only in response to the Browse action. Opening a dashboard, selecting an entry and opening existing result disclosures do not initiate another source request. The Registry list is bounded to 512 entries, with an explicit error if it exceeds that limit. This uses the existing IC Widgets transport and leaves Network Nexus untouched.

## Qualification

Run `npm --prefix web test` and the existing certified browser harness with `EXPECT_REGISTERED_TOPOLOGY=1 EXPECT_SUBNET_LIST=1`. The existing historical replay also verifies that browsing reads only the pinned Registry head and list, while returning the recorded subnet. This is a subsequent development candidate. Frozen Package B and Subnet Details-only packages keep their earlier scope.

The certified loopback browser rehearsal exercised 98 fixture subnet IDs at Registry 104 on an independent 390-pixel screen and in the desktop Nexus composition. Each explicit browse made one Reviewer update. Selecting from the list made none. Loading the chosen subnet made one snapshot update, and inspecting its supplied node made none. The harness also verified certified delivery, exact framing, raw-route refusal and no external requests.

All 114 web tests passed. The recorded historical replay passed, including the directory scope assertion at Registry 66,013. The generated interface passed the compatibility check against the predecessor.

[Mobile subnet picker](390-registered-subnet-picker.png) · [Desktop result](1280-direct-subnet.png) · [Browser trace](browser.json)
