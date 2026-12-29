<#import "template.ftl" as layout>
<@layout.emailLayout>
<@layout.title>${msg("existsTitle")}</@layout.title>
<@layout.text>${msg("existsText")}</@layout.text>
<#if link?has_content><@layout.button href=link>${msg("existsButton")}</@layout.button></#if>
<@layout.text>${msg("existsHelp")}</@layout.text>
<@layout.small>${msg("existsNotYou")}</@layout.small>
<#if link?has_content><@layout.address href=link/></#if>
</@layout.emailLayout>
