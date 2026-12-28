<#-- 04, with a link instead of a code. The same whether the email had an account or not: nothing here may depend on it. -->
<#import "template.ftl" as layout>
<#import "ui.ftl" as ui>
<@layout.page title=msg("sentTitle")>
<@ui.feather class="account-feather04"/>
<form action="${url.loginAction}" method="post" novalidate class="screen-body" id="confirm-email">
<div class="screen-content sent-content">
<@layout.header>
<button type="submit" name="change" value="yes" aria-label="${msg("back")}" class="ui-square"><@ui.icon name="chevronLeft"/></button>
<@ui.stepBar step=2/>
</@layout.header>
<div class="account-titleBlock sent-title"><@ui.headline class="account-codeTitle">${msg("sentTitle")}</@ui.headline>
<p class="account-legal sent-text">${msg("confirmEmailText")} <span class="account-email">${email}</span></p>
<p class="account-legal">${msg("confirmEmailHelp", validMinutes)}</p></div>
<@layout.message/>
<div class="account-codeRow">
<#if secondsLeft gt 0><span hidden class="account-countdown" data-seconds-left="${secondsLeft?c}" data-then="again" data-text="${msg("confirmEmailAgainIn")}"></span></#if>
<button type="submit" id="again" name="again" value="yes" class="account-resend">${msg("confirmEmailAgain")}</button>
<button type="submit" name="change" value="yes" class="account-resend">${msg("confirmEmailChange")}</button>
</div>
</div>
</form>
</@layout.page>
