<#import "template.ftl" as layout>
<#import "ui.ftl" as ui>
<#assign byHand = mode?? && mode == "manual">
<@layout.page title=msg("loginTotpTitle")>
<form action="${url.loginAction}" method="post" novalidate class="screen-body">
<@layout.content>
<@layout.header><@ui.logo/></@layout.header>
<@ui.headline>${msg("loginTotpTitle")}</@ui.headline>
<#if !messagesPerField.existsError("totp", "userLabel")><@layout.message/></#if>
<ol class="totp-steps">
<li><p>${msg("loginTotpStep1")}</p><p><#list totp.supportedApplications as app>${msg(app)}<#sep>, </#list></p></li>
<li>
<#if byHand>
<p>${msg("loginTotpManualStep2")}</p><p class="totp-key">${totp.totpSecretEncoded}</p>
<a class="account-inlineLink" href="${totp.qrUrl}">${msg("loginTotpScanBarcode")}</a>
<#else>
<p>${msg("loginTotpStep2")}</p><img class="totp-qr" src="data:image/png;base64, ${totp.totpSecretQrCode}" alt="${msg("totpQr")}">
<a class="account-inlineLink" href="${totp.manualUrl}">${msg("loginTotpUnableToScan")}</a>
</#if>
</li>
<li><p>${msg("loginTotpStep3")}</p></li>
</ol>
<input type="hidden" name="totpSecret" value="${totp.totpSecret}">
<#if mode??><input type="hidden" name="mode" value="${mode}"></#if>
<div class="account-fields">
<@ui.codeField name="totp" label=msg("authenticatorCode") error=ui.errorOf("totp") focus=false/>
<@ui.field name="userLabel" label=msg("loginTotpDeviceName") error=ui.errorOf("userLabel") autocomplete="off"/>
</div>
</@layout.content>
<@layout.actions>
<@ui.submit>${msg("doSubmit")}</@ui.submit>
<#if isAppInitiatedAction??><@ui.submit kind="quiet" name="cancel-aia" value="true" arrow=false>${msg("doCancel")}</@ui.submit></#if>
</@layout.actions>
</form>
</@layout.page>
