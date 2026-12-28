<#-- 02. Also where Keycloak goes after asking to recover the password: then it is «we have written to you». -->
<#import "template.ftl" as layout>
<#import "ui.ftl" as ui>
<#if message?has_content && message.summary == msg("emailSentMessage")>
<@layout.page title=msg("sentTitle")>
<@ui.feather class="account-feather04"/>
<div class="screen-body" id="reset-sent" data-here="${url.loginAction}">
<div class="screen-content sent-content">
<@layout.header><@ui.back href=url.loginUrl/></@layout.header>
<div class="account-titleBlock sent-title"><@ui.headline class="account-codeTitle">${msg("sentTitle")}</@ui.headline>
<p class="account-legal sent-text">${msg("resetSentText")}</p>
<p class="account-legal">${msg("resetSentHelp")}</p></div>
<div class="account-codeRow"><a href="${url.loginResetCredentialsUrl}">${msg("resetAgain")}</a><a href="${url.loginUrl}">${msg("backToLogin")}</a></div>
</div>
</div>
</@layout.page>
<#else>
<#assign wrong = messagesPerField.existsError("username", "password")>
<#assign known = usernameHidden?? || (auth?has_content && auth.showUsername())>
<@layout.page title=msg("signInTitle") hero=true>
<div class="screen-hero">
<@ui.featherTrio/>
<#if ui.home()?has_content><@ui.back href=ui.home() onLight=true/></#if>
<@ui.headline class="account-heroTitle">${msg("signInTitle")}</@ui.headline>
</div>
<form action="${url.loginAction}" method="post" novalidate class="screen-body screen-panel">
<@layout.content>
<#if !wrong><@layout.message/></#if>
<#if known>
<div><p class="account-legal">${msg("signInAs")} <span class="account-email">${(auth.attemptedUsername)!}</span></p>
<a class="account-inlineLink" href="${url.loginRestartFlowUrl}">${msg("signInOther")}</a></div>
<@ui.whose email=(auth.attemptedUsername)!""/>
<#else>
<@ui.emailField name="username" value=(login.username)!"" invalid=wrong describedBy=wrong?then("wrong", "")/>
</#if>
<@ui.field name="password" label=msg("password") type="password" invalid=wrong describedBy=wrong?then("wrong", "") autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false"/>
<#if wrong><@ui.notice id="wrong">${ui.errorOf("username", "password")}</@ui.notice></#if>
<#if realm.resetPasswordAllowed><a href="${url.loginResetCredentialsUrl}" class="account-inlineLink">${msg("doForgotPassword")}</a></#if>
</@layout.content>
<@layout.actions>
<@ui.submit>${msg("doLogIn")}</@ui.submit>
<#if realm.registrationAllowed && !known><@ui.buttonLink href=url.registrationUrl>${msg("doRegister")}</@ui.buttonLink></#if>
</@layout.actions>
</form>
</@layout.page>
</#if>
