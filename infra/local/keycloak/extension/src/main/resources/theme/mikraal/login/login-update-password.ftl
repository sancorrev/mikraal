<#import "template.ftl" as layout>
<#import "ui.ftl" as ui>
<#-- What the password policy refuses comes without a field. -->
<#assign wrong = ui.errorOf("password")>
<#if !wrong?has_content && message?has_content && message.type == "error" && !messagesPerField.existsError("password-confirm")><#assign wrong = message.summary></#if>
<@layout.page title=msg("choosePasswordTitle")>
<form action="${url.loginAction}" method="post" novalidate class="screen-body">
<@layout.content>
<@layout.header><@ui.logo/></@layout.header>
<div class="account-titleBlock"><@ui.headline>${msg("choosePasswordTitle")}</@ui.headline>
<p class="ui-subtitle">${msg("choosePasswordText")} <span class="account-email">${username!""}</span></p></div>
<@ui.whose email=username!""/>
<div class="account-fields">
<@ui.field name="password-new" label=msg("passwordNew") type="password" error=wrong describedBy="help" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false"/>
<p id="help" class="account-legal">${msg("choosePasswordHelp")}</p>
<@ui.field name="password-confirm" label=msg("passwordConfirm") type="password" error=ui.errorOf("password-confirm") autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false"/>
</div>
<#-- Whoever recovers the password may be doing it because somebody else has it. -->
<input type="hidden" name="logout-sessions" value="on">
</@layout.content>
<@layout.actions>
<@ui.submit>${msg("choosePasswordSubmit")}</@ui.submit>
<#if isAppInitiatedAction??><@ui.submit kind="quiet" name="cancel-aia" value="true" arrow=false>${msg("doCancel")}</@ui.submit></#if>
</@layout.actions>
</form>
</@layout.page>
