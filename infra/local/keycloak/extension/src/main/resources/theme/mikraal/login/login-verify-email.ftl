<#-- Keycloak's own, for an account with a password whose email was never verified. Sign-up does not come here: confirm-email.ftl. -->
<#import "template.ftl" as layout>
<#import "ui.ftl" as ui>
<@layout.page title=msg("sentTitle")>
<@ui.feather class="account-feather04"/>
<form action="${url.loginAction}" method="post" novalidate class="screen-body">
<div class="screen-content sent-content">
<div class="account-titleBlock sent-title"><@ui.headline class="account-codeTitle">${msg("sentTitle")}</@ui.headline>
<p class="account-legal sent-text">${msg("confirmEmailText")} <span class="account-email">${(verifyEmail)!((user.email)!"")}</span></p>
<p class="account-legal">${msg("verifyEmailHelp")}</p></div>
<@layout.message/>
<div class="account-codeRow"><button type="submit" class="account-resend">${msg("confirmEmailAgain")}</button></div>
</div>
</form>
</@layout.page>
