mod budget;
mod diagnostics;
mod evidence;
mod governance_archive;
mod ingestion;
mod metrics_archive;
mod model;
mod on_demand;
mod probe;
mod registry_sync;
mod review_records;
mod reviews;
mod store;

use candid::Principal;
use nexus_domain::{Hash, MembershipAction};
pub use nexus_ic_sources::projection::RecordKey;
use nexus_review_engine::{ProposalEvidence, Review, ScenarioId};

pub use budget::{Limits, Stop, Usage};
pub use diagnostics::{ProbeBudget, ReplyPage, Status};
pub use evidence::{EvidenceManifest, SourceObservation, SourceStatus};
pub use governance_archive::{
    ActionStatus, CapturePage, DiscoveryStatus, ProposalCapture, ProposalStatus,
};
pub use ingestion::{COLLECTION_LIMITS, CollectionStatus, Work};
pub use metrics_archive::{
    CollectionGap, HistoryKind, MetricConflict, MetricConflictPage, MetricPage, MetricRows,
    MetricSample, MetricsRosterStatus, SubnetCollection, SuccessfulHistory,
};
pub use model::{Observation, ProbeRequest, Receipt, Sources};
pub use on_demand::{
    AdministrationBinding, AdministrationObservation, AdministrationRelationships,
    AdministrationSelection, BaselineReference, BoundaryReference, BoundaryReview,
    CandidateAssignment, CapturedComparison, DetailComparisonInput, DetailKeys, DetailRecords,
    FirewallCapture, IncomingAssignment, IncomingCoverage, LiveError, LiveMembershipComparison,
    LivePerformance, LiveReceipt, LiveResponse, LiveReview, LiveSubnetActivity, LiveSubnetSnapshot,
    LiveUsage, ObservedPurpose, PolicySnapshot, ProposalInspection, RegistryRole,
    RequestedReference, SplitObservation, VerifiedMembershipExecution,
};
#[cfg(feature = "prepared-results")]
pub use on_demand::{
    PreparedCatalogue, PreparedObservation, PreparedRead, PreparedSnapshot, PreparedSourceReply,
};
pub use registry_sync::{
    Assignment, KeyPage, ProviderPage, RecordAt, RecordEvidence, RegistryBlock, RegistryLimit,
    RegistryLimits, RegistryRecovery, RegistryStatus,
};
pub use reviews::{
    CompletedReview, PerformancePage, PerformanceRequest, ReviewFailure, ReviewJob, ReviewJobState,
    ReviewRequest, ScopeCursor, ScopePage, ScopeRequest, SelectedProposal,
};

#[ic_cdk::init]
fn init(local_sources: Option<Sources>) {
    if let Some(sources) = local_sources {
        if !cfg!(feature = "local-fixtures") {
            ic_cdk::trap("source overrides require a fixture build");
        }
        let mut config = store::config();
        config.sources = sources;
        store::put_config(config);
    }
    #[cfg(feature = "prepared-results")]
    on_demand::restore_prepared_certificate();
}

#[ic_cdk::post_upgrade]
fn post_upgrade() {
    #[cfg(feature = "prepared-results")]
    on_demand::restore_prepared_certificate();
    diagnostics::restore();
    ingestion::restore();
}

fn require_controller() -> Result<(), String> {
    if ic_cdk::api::is_controller(&ic_cdk::api::msg_caller()) {
        Ok(())
    } else {
        Err("controller required".into())
    }
}

use on_demand::NodeDetailsSnapshot;

ic_cdk::export_candid!();
