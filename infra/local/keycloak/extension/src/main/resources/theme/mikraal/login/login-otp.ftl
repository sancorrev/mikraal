<#import "template.ftl" as layout>
<#import "ui.ftl" as ui>
<@layout.page title=msg("codeTitle")>
<form action="${url.loginAction}" method="post" novalidate class="screen-body">
<@layout.content>
<@layout.header><@ui.back href=url.loginRestartFlowUrl/></@layout.header>
<div class="account-titleBlock"><@ui.headline>${msg("codeTitle")}</@ui.headline><p class="ui-subtitle">${msg("codeText")}</p></div>
<#if !messagesPerField.existsError("totp")><@layout.message/></#if>
<#if otpLogin.userOtpCredentials?size gt 1>
<fieldset class="stock"><legend>${msg("codeFrom")}</legend>
<#list otpLogin.userOtpCredentials as one>
<label class="ui-check"><input type="radio" name="selectedCredentialId" value="${one.id}"<#if one.id == otpLogin.selectedCredentialId> checked</#if>> ${one.userLabel!}</label>
</#list>
</fieldset>
</#if>
<@ui.codeField name="otp" label=msg("loginOtpOneTime") error=ui.errorOf("totp")/>
</@layout.content>
<@layout.actions><@ui.submit>${msg("doLogIn")}</@ui.submit></@layout.actions>
</form>
</@layout.page>
