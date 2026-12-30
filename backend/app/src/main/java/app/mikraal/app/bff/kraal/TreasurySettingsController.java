package app.mikraal.app.bff.kraal;

import app.mikraal.platform.errors.BusinessError;
import app.mikraal.treasury.api.TreasurySettings;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Package 13. The account the families transfer to and the sibling discount. The rules and permissions are in the module. */
@RestController
class TreasurySettingsController {

    record GroupAccount(UUID id, String holder, String iban, Instant since) {
    }

    record SiblingDiscount(int twoPercent, int threeOrMorePercent) {
    }

    record GroupTreasurySettings(GroupAccount account, SiblingDiscount siblingDiscount) {
    }

    record NewGroupAccount(String holder, String iban) {
    }

    record SiblingDiscountChange(Integer twoPercent, Integer threeOrMorePercent) {
    }

    private final TreasurySettings settings;

    TreasurySettingsController(TreasurySettings settings) {
        this.settings = settings;
    }

    @GetMapping(path = "/v1/kraal/treasury-settings", produces = "application/json")
    GroupTreasurySettings view() {
        return view(settings.view());
    }

    @PutMapping(path = "/v1/kraal/treasury-settings/accounts/{id}", consumes = "application/json", produces = "application/json")
    GroupTreasurySettings changeAccount(@PathVariable UUID id, @RequestBody NewGroupAccount b) {
        return view(settings.changeAccount(id, b.holder(), b.iban()));
    }

    @PutMapping(path = "/v1/kraal/treasury-settings/sibling-discount", consumes = "application/json", produces = "application/json")
    GroupTreasurySettings changeSiblingDiscount(@RequestBody SiblingDiscountChange b) {
        if (b.twoPercent() == null || b.threeOrMorePercent() == null) {
            throw new BusinessError("invalid-request", 400,
                    Map.of("fields", List.of(b.twoPercent() == null ? "twoPercent" : "threeOrMorePercent")));
        }
        return view(settings.changeSiblingDiscount(b.twoPercent(), b.threeOrMorePercent()));
    }

    private static GroupTreasurySettings view(TreasurySettings.Settings s) {
        TreasurySettings.Account a = s.account();
        return new GroupTreasurySettings(a == null ? null : new GroupAccount(a.id(), a.holder(), a.iban(), a.since()),
                new SiblingDiscount(s.siblingDiscount().twoPercent(), s.siblingDiscount().threeOrMorePercent()));
    }
}
