<#-- Keycloak's own, for an account with a password whose email was never verified. Sign-up does not come here: confirm-email.ftl. -->
<#import "template.ftl" as layout>
<#import "ui.ftl" as ui>
<@layout.page title=msg("sentTitle")>
<@ui.feather class="sent-feather"/>
<form action="${url.loginAction}" method="post" novalidate class="screen-body">
<div class="screen-content sent-content">
<div class="account-titleBlock sent-title"><@ui.headline class="sent-headline">${msg("sentTitle")}</@ui.headline>
<p class="account-legal sent-text">${msg("confirmEmailText")} <span class="address">${(verifyEmail)!((user.email)!"")}</span></p>
<p class="account-legal">${msg("verifyEmailHelp")}</p></div>
<@layout.message/>
<div class="sent-row"><button type="submit" class="again">${msg("confirmEmailAgain")}</button></div>
</div>
</form>
</@layout.page>
