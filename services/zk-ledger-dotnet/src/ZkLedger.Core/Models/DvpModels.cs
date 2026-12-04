namespace ZkLedger.Core.Models;

public sealed record DvpParticipant(
    string AccountId,
    string LegalName,
    string Bic,
    string Lei,
    long CbdcCashCents,
    long BondUnitsHeld);

public sealed record DvpTradeRequest(
    string TradeId,
    string Isin,
    string SecurityName,
    long QuantityUnits,
    long UnitPriceCents,
    string Currency,
    DvpParticipant Buyer,
    DvpParticipant Seller,
    bool SimulateCashShortfall = false,
    bool SimulateBondShortfall = false);

public sealed record DvpLedgerMutation(
    string AccountId,
    long CashBeforeCents,
    long CashAfterCents,
    long BondsBefore,
    long BondsAfter);

public sealed record DvpSettlementResult(
    string TradeId,
    string Status,
    bool IsAtomicSuccess,
    string FailureReason,
    string Uetr,
    long SettlementNotionalCents,
    string Currency,
    string Isin,
    long QuantityUnits,
    string SettlementCommitmentHash,
    long PreTradeTotalCashCents,
    long PostTradeTotalCashCents,
    long PreTradeTotalBonds,
    long PostTradeTotalBonds,
    DvpLedgerMutation BuyerMutation,
    DvpLedgerMutation SellerMutation,
    string Iso20022Pacs008Xml);
