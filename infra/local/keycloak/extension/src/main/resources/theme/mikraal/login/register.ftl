<#-- 03, asking only for the email: the password comes after opening the link, and the two boxes in 05 (S193). -->
<#import "template.ftl" as layout>
<#import "ui.ftl" as ui>
<#assign families = ((client.attributes["mikraal.audience"])!"") == "families">
<@layout.page title=msg("signUpTitle")>
<form action="${url.registrationAction}" method="post" novalidate class="screen-body">
<@layout.content>
<@layout.header>
<#if ui.home()?has_content><@ui.back href=ui.home()/></#if>
<@ui.stepBar step=1/>
</@layout.header>
<div class="account-titleBlock"><@ui.headline>${msg("signUpTitle")}</@ui.headline><p class="ui-subtitle">${msg(families?then("signUpForFamilies", "signUpForAnyone"))}</p></div>
<#if linkExpired??><@ui.notice role="status">${msg("expiredActionTokenSessionExistsMessage")}</@ui.notice><#elseif !messagesPerField.existsError("email", "username")><@layout.message/></#if>
<div class="account-fields">
<@ui.emailField name="email" value=(register.formData.email)!(emailWritten!"") error=ui.errorOf("email", "username") describedBy="help" autocomplete="username"/>
<p id="help" class="account-legal">${msg("signUpHelp")}</p>
</div>
</@layout.content>
<@layout.actions>
<@ui.submit>${msg("signUpSubmit")}</@ui.submit>
<@ui.buttonLink href=url.loginUrl>${msg("haveAccount")}</@ui.buttonLink>
</@layout.actions>
</form>
</@layout.page>
