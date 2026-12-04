using System.Globalization;
using System.Security;
using ZkLedger.Core.Models;

namespace ZkLedger.Core.Crypto;

/// <summary>
/// Atomic ISO 20022 pacs.008 Delivery-vs-Payment (DvP Model 1) clearing engine
/// executing zero-settlement-risk swaps between Tokenized Treasury Bonds and Wholesale CBDC.
/// </summary>
public sealed class Iso20022DvpEngine
{
    public DvpSettlementResult ExecuteAtomicDvP(DvpTradeRequest request)
    {
        if (request.QuantityUnits <= 0 || request.UnitPriceCents <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(request), "Trade quantity and unit price must be strictly positive.");
        }

        long notionalCents = checked(request.QuantityUnits * request.UnitPriceCents);
        long buyerCashAvailable = request.SimulateCashShortfall
            ? Math.Max(0L, notionalCents - 500_000_000L)
            : request.Buyer.CbdcCashCents;
        long sellerBondsAvailable = request.SimulateBondShortfall
            ? Math.Max(0L, request.QuantityUnits - 5_000L)
            : request.Seller.BondUnitsHeld;

        long preTotalCash = checked(buyerCashAvailable + request.Seller.CbdcCashCents);
        long preTotalBonds = checked(request.Buyer.BondUnitsHeld + sellerBondsAvailable);

        string uetr = BuildDeterministicUetr(request.TradeId, request.Isin, notionalCents);

        string failureReason = string.Empty;
        if (request.Buyer.Lei.Length != 20 || request.Seller.Lei.Length != 20)
        {
            failureReason = "ISO 17442 LEI validation failed: counterparty Legal Entity Identifier must be 20 characters.";
        }
        else if (buyerCashAvailable < notionalCents)
        {
            failureReason = $"ATOMIC_ROLLBACK_CASH_SHORTFALL: Buyer wCBDC balance ({buyerCashAvailable / 100.0:N2} {request.Currency}) is below required DvP notional ({notionalCents / 100.0:N2} {request.Currency}). Zero legs mutated.";
        }
        else if (sellerBondsAvailable < request.QuantityUnits)
        {
            failureReason = $"ATOMIC_ROLLBACK_BOND_SHORTFALL: Seller tokenized bond inventory ({sellerBondsAvailable:N0} units of {request.Isin}) is below required delivery ({request.QuantityUnits:N0} units). Zero legs mutated.";
        }

        bool isSuccess = string.IsNullOrEmpty(failureReason);

        long buyerCashAfter = isSuccess ? buyerCashAvailable - notionalCents : buyerCashAvailable;
        long sellerCashAfter = isSuccess ? request.Seller.CbdcCashCents + notionalCents : request.Seller.CbdcCashCents;
        long buyerBondsAfter = isSuccess ? request.Buyer.BondUnitsHeld + request.QuantityUnits : request.Buyer.BondUnitsHeld;
        long sellerBondsAfter = isSuccess ? sellerBondsAvailable - request.QuantityUnits : sellerBondsAvailable;

        long postTotalCash = checked(buyerCashAfter + sellerCashAfter);
        long postTotalBonds = checked(buyerBondsAfter + sellerBondsAfter);

        string status = isSuccess ? "SETTLED_ATOMIC" : "REJECTED_ROLLED_BACK";

        string commitmentInput = string.Create(
            CultureInfo.InvariantCulture,
            $"DVP|{request.TradeId}|{status}|{uetr}|{request.Isin}|{request.QuantityUnits}|{notionalCents}|{request.Currency}|{request.Buyer.Lei}|{request.Seller.Lei}");
        string commitmentHash = MerkleSumTreeEngine.Sha256Hex(commitmentInput);

        string xml = BuildPacs008Xml(request, uetr, notionalCents, status, commitmentHash);

        return new DvpSettlementResult(
            TradeId: request.TradeId,
            Status: status,
            IsAtomicSuccess: isSuccess,
            FailureReason: failureReason,
            Uetr: uetr,
            SettlementNotionalCents: notionalCents,
            Currency: request.Currency,
            Isin: request.Isin,
            QuantityUnits: request.QuantityUnits,
            SettlementCommitmentHash: commitmentHash,
            PreTradeTotalCashCents: preTotalCash,
            PostTradeTotalCashCents: postTotalCash,
            PreTradeTotalBonds: preTotalBonds,
            PostTradeTotalBonds: postTotalBonds,
            BuyerMutation: new DvpLedgerMutation(
                request.Buyer.AccountId,
                buyerCashAvailable,
                buyerCashAfter,
                request.Buyer.BondUnitsHeld,
                buyerBondsAfter),
            SellerMutation: new DvpLedgerMutation(
                request.Seller.AccountId,
                request.Seller.CbdcCashCents,
                sellerCashAfter,
                sellerBondsAvailable,
                sellerBondsAfter),
            Iso20022Pacs008Xml: xml);
    }

    private static string BuildDeterministicUetr(string tradeId, string isin, long notionalCents)
    {
        string h = MerkleSumTreeEngine.Sha256Hex($"UETR|{tradeId}|{isin}|{notionalCents}");
        return $"{h[..8]}-{h[8..12]}-4{h[13..16]}-a{h[17..20]}-{h[20..32]}";
    }

    private static string BuildPacs008Xml(
        DvpTradeRequest req,
        string uetr,
        long notionalCents,
        string status,
        string commitmentHash)
    {
        string amountFormatted = (notionalCents / 100.0m).ToString("0.00", CultureInfo.InvariantCulture);
        string msgId = SecurityElement.Escape(req.TradeId) ?? string.Empty;
        string ccy = SecurityElement.Escape(req.Currency) ?? string.Empty;
        string isin = SecurityElement.Escape(req.Isin) ?? string.Empty;
        string buyerName = SecurityElement.Escape(req.Buyer.LegalName) ?? string.Empty;
        string buyerBic = SecurityElement.Escape(req.Buyer.Bic) ?? string.Empty;
        string buyerLei = SecurityElement.Escape(req.Buyer.Lei) ?? string.Empty;
        string sellerName = SecurityElement.Escape(req.Seller.LegalName) ?? string.Empty;
        string sellerBic = SecurityElement.Escape(req.Seller.Bic) ?? string.Empty;
        string sellerLei = SecurityElement.Escape(req.Seller.Lei) ?? string.Empty;

        return $"""
<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pacs.008.001.10">
  <FIToFICstmrCdtTrf>
    <GrpHdr>
      <MsgId>{msgId}</MsgId>
      <CreDtTm>2026-12-04T04:00:00Z</CreDtTm>
      <NbOfTxs>1</NbOfTxs>
      <SttlmInf>
        <SttlmMtd>CLRG</SttlmMtd>
        <ClrSys><Prtry>VERIFLOW-ZK-DVP-M1</Prtry></ClrSys>
      </SttlmInf>
    </GrpHdr>
    <CdtTrfTxInf>
      <PmtId>
        <EndToEndId>{msgId}-DVP-LEG</EndToEndId>
        <UETR>{uetr}</UETR>
      </PmtId>
      <IntrBkSttlmAmt Ccy="{ccy}">{amountFormatted}</IntrBkSttlmAmt>
      <Dbtr>
        <Nm>{buyerName}</Nm>
        <Id><OrgId><LEI>{buyerLei}</LEI></OrgId></Id>
      </Dbtr>
      <DbtrAgt><FinInstnId><BICFI>{buyerBic}</BICFI></FinInstnId></DbtrAgt>
      <CdtrAgt><FinInstnId><BICFI>{sellerBic}</BICFI></FinInstnId></CdtrAgt>
      <Cdtr>
        <Nm>{sellerName}</Nm>
        <Id><OrgId><LEI>{sellerLei}</LEI></OrgId></Id>
      </Cdtr>
      <RmtInf>
        <Ustrd>DVP_STATUS={status};ISIN={isin};QTY={req.QuantityUnits};ZK_COMMIT={commitmentHash[..24]}</Ustrd>
      </RmtInf>
    </CdtTrfTxInf>
  </FIToFICstmrCdtTrf>
</Document>
""";
    }
}
